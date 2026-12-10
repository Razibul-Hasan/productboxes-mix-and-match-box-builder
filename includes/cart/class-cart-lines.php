<?php
/**
 * Box lines in the cart: session, server pricing, display, coupons and items mode.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Cart;

use MixMax\BoxBuilder\Campaigns\Campaign_Repository;
use MixMax\BoxBuilder\Campaigns\Placement;
use MixMax\BoxBuilder\Settings\Settings;

defined( 'ABSPATH' ) || exit;

/**
 * A box is a container product line carrying `mmbb_box`. In items mode the container is a
 * header line priced at the gift-wrap fee only, and each item is its own line with `mmbb_parent`.
 */
final class Cart_Lines {
	/**
	 * Guards the repricing so removing a line inside it cannot start it again.
	 *
	 * @var bool
	 */
	private static $running = false;

	/**
	 * A header and its children must be validated together after assembly.
	 *
	 * @var bool
	 */
	private static $assembling = false;

	/**
	 * How many Store API requests are running; their item data carries the Edit box link.
	 *
	 * @var int
	 */
	private $store_api = 0;

	/**
	 * The cart line the Store API is shaping right now, seen through its images filter.
	 * Cart block pages preload the cart without a REST dispatch, so this is their signal.
	 *
	 * @var string
	 */
	private $store_api_item = '';

	/**
	 * Defer box validation while related lines are being added or removed.
	 *
	 * @param callable $callback Cart changes.
	 * @return mixed
	 */
	public static function while_assembling( $callback ) {
		$previous         = self::$assembling;
		self::$assembling = true;
		try {
			return call_user_func( $callback );
		} finally {
			self::$assembling = $previous;
		}
	}

	/** Register hooks. */
	public function register() {
		add_filter( 'woocommerce_get_cart_item_from_session', array( $this, 'restore_from_session' ), 10, 2 );
		add_action( 'woocommerce_before_calculate_totals', array( $this, 'reprice' ), 20 );
		add_filter( 'woocommerce_get_item_data', array( $this, 'item_data' ), 10, 2 );
		add_action( 'woocommerce_after_cart_item_name', array( $this, 'edit_link' ), 10, 2 );
		add_filter( 'rest_request_before_callbacks', array( $this, 'enter_store_api' ), 10, 3 );
		add_filter( 'rest_request_after_callbacks', array( $this, 'leave_store_api' ), 10, 3 );
		add_filter( 'woocommerce_store_api_cart_item_images', array( $this, 'mark_store_api_item' ), 10, 3 );
		add_filter( 'woocommerce_coupon_is_valid_for_product', array( $this, 'coupon_valid_for_product' ), 10, 4 );
		add_filter( 'woocommerce_coupon_get_items_to_apply', array( $this, 'coupon_items_to_apply' ), 10, 2 );
		add_filter( 'woocommerce_cart_item_quantity', array( $this, 'lock_quantity' ), 10, 3 );
		add_filter( 'woocommerce_store_api_product_quantity_editable', array( $this, 'quantity_editable' ), 10, 3 );
		add_filter( 'woocommerce_cart_item_remove_link', array( $this, 'hide_child_remove_link' ), 10, 2 );
		add_action( 'woocommerce_cart_item_removed', array( $this, 'remove_children' ), 10, 2 );
		if ( did_action( 'woocommerce_blocks_loaded' ) ) {
			$this->register_store_api_data();
		} else {
			add_action( 'woocommerce_blocks_loaded', array( $this, 'register_store_api_data' ) );
		}
	}

	/**
	 * Remove a box line and, through the removal hook, its item lines.
	 *
	 * @param string $key Cart item key of the box line.
	 */
	public static function remove_box( $key ) {
		if ( function_exists( 'WC' ) && WC()->cart instanceof \WC_Cart ) {
			WC()->cart->remove_cart_item( $key );
		}
	}

	/**
	 * Add one line per item under a header line (items mode).
	 *
	 * @param string $header_key Header cart item key.
	 * @param array  $box        Box data.
	 * @return bool Whether every item was added.
	 */
	public static function add_children( $header_key, array $box ) {
		foreach ( $box['items'] as $item ) {
			$attributes = $item['variation_id'] > 0 ? wc_get_product_variation_attributes( $item['variation_id'] ) : array();
			$added      = WC()->cart->add_to_cart(
				$item['product_id'],
				$item['qty'],
				$item['variation_id'],
				$attributes,
				array(
					'mmbb_parent' => $header_key,
				)
			);
			if ( ! $added ) {
				return false;
			}
		}
		if ( ! empty( $box['free_gift'] ) && is_array( $box['free_gift'] ) ) {
			// The gift is its own line: it is priced at zero and never counts as a pick.
			$added = WC()->cart->add_to_cart(
				$box['free_gift']['product_id'],
				1,
				0,
				array(),
				array(
					'mmbb_parent'    => $header_key,
					'mmbb_free_gift' => true,
				)
			);
			if ( ! $added ) {
				return false;
			}
		}
		return true;
	}

	/**
	 * Keep box data when the cart is rebuilt from the session.
	 *
	 * @param array $data   Cart item built so far.
	 * @param array $values Stored session values.
	 * @return array
	 */
	public function restore_from_session( $data, $values ) {
		if ( isset( $values['mmbb_box'] ) && is_array( $values['mmbb_box'] ) ) {
			$data['mmbb_box'] = $values['mmbb_box'];
		}
		if ( isset( $values['mmbb_parent'] ) && is_string( $values['mmbb_parent'] ) ) {
			$data['mmbb_parent'] = $values['mmbb_parent'];
		}
		if ( ! empty( $values['mmbb_free_gift'] ) ) {
			$data['mmbb_free_gift'] = true;
		}
		return $data;
	}

	/**
	 * Price every box line from current product prices. Runs once per calculation.
	 *
	 * A box that is no longer valid (campaign over, item gone or out of stock) is removed with a notice.
	 *
	 * @param \WC_Cart $cart Cart.
	 */
	public function reprice( $cart ) {
		if ( self::$running || self::$assembling || ( is_admin() && ! wp_doing_ajax() ) || ! $cart instanceof \WC_Cart ) {
			return;
		}
		self::$running = true;
		try {
			$repo = new Campaign_Repository();
			foreach ( $cart->get_cart() as $key => $line ) {
				// Lines removed earlier in this loop (a header takes its children with it) are skipped.
				if ( ! isset( $cart->cart_contents[ $key ] ) ) {
					continue;
				}
				if ( isset( $line['mmbb_parent'] ) ) {
					$this->check_child( $cart, $key, $line );
				} elseif ( isset( $line['mmbb_box'] ) ) {
					$this->price_box( $cart, $repo, $key, $line );
				}
			}
		} finally {
			self::$running = false;
		}
	}

	/**
	 * Price one box line.
	 *
	 * @param \WC_Cart            $cart Cart.
	 * @param Campaign_Repository $repo Repository.
	 * @param string              $key  Cart item key.
	 * @param array               $line Cart item.
	 */
	private function price_box( \WC_Cart $cart, Campaign_Repository $repo, $key, array $line ) {
		$box      = $line['mmbb_box'];
		$campaign = is_array( $box ) && isset( $box['campaign_id'] ) ? $repo->find( (int) $box['campaign_id'] ) : null;
		if ( ! $campaign || empty( $box['items'] ) || ! is_array( $box['items'] ) ) {
			$this->drop( $cart, $key, $line, 'campaign_unavailable' );
			return;
		}

		$items_mode = isset( $box['mode'] ) && 'items' === $box['mode'];
		$picks      = $box['items'];
		if ( $items_mode ) {
			$picks = $this->picks_from_children( $cart, $key );
			if ( ! $this->children_match( $box['items'], $picks ) ) {
				$this->drop( $cart, $key, $line, 'invalid_box' );
				return;
			}
		}

		$gift     = isset( $box['gift'] ) && is_array( $box['gift'] ) ? $box['gift'] : array();
		$options  = array(
			'size'      => isset( $box['size'] ) ? (int) $box['size'] : 0,
			'gift_wrap' => ! empty( $gift['enabled'] ),
			'anchor'    => isset( $box['anchor'] ) ? (int) $box['anchor'] : 0,
			// The result the shopper was shown. A reprice keeps it, so a best seller moving up the list never drops a box.
			'quiz'      => isset( $box['quiz_answers']['ids'] ) && is_array( $box['quiz_answers']['ids'] ) ? $box['quiz_answers']['ids'] : array(),
			'quiz_set'  => isset( $box['quiz_answers']['set'] ) && is_array( $box['quiz_answers']['set'] ) ? array_map( 'intval', $box['quiz_answers']['set'] ) : null,
		);
		$boxes    = $items_mode ? 1 : max( 1, (int) $line['quantity'] );
		$resolved = Box_Resolver::resolve( $campaign, $picks, $options, $key, $boxes );
		if ( 'out_of_stock' === $resolved['error'] && $boxes > 1 ) {
			// More boxes than the items' stock allows (say the quantity was raised in the cart): keep as many as fit.
			$fits = $this->most_boxes_in_stock( $campaign, $picks, $options, $key, $boxes - 1 );
			if ( $fits > 0 ) {
				$resolved                                = Box_Resolver::resolve( $campaign, $picks, $options, $key, $fits );
				$cart->cart_contents[ $key ]['quantity'] = $fits;
				wc_add_notice(
					sprintf(
						/* translators: 1: box name, 2: how many of the box the cart now holds */
						__( 'There is not enough stock for more of %1$s, so your cart now holds %2$d.', 'productboxes-mix-and-match-box-builder' ),
						$line['data'] instanceof \WC_Product ? $line['data']->get_name() : __( 'Your box', 'productboxes-mix-and-match-box-builder' ),
						$fits
					),
					'notice'
				);
			}
		}
		if ( null !== $resolved['error'] ) {
			$this->drop( $cart, $key, $line, $resolved['error'] );
			return;
		}

		$quote = $resolved['quote'];
		$cart->cart_contents[ $key ]['mmbb_box']['items'] = $resolved['items'];
		$cart->cart_contents[ $key ]['mmbb_box']['quote'] = $quote;

		if ( $items_mode ) {
			// The header only carries the gift wrap fee, and the item lines decide whether the items ship.
			// Gift wrap is a physical extra, so a wrapped box still ships.
			$cart->cart_contents[ $key ]['data']->set_virtual( empty( $gift['enabled'] ) );
			$cart->cart_contents[ $key ]['data']->set_price( Box_Resolver::to_decimal( $quote['fee'] ) );
			$this->price_children( $cart, $key, $resolved['items'], $quote );
			$kept = $this->price_gift_line( $cart, $key, $resolved['free_gift'] );
			$cart->cart_contents[ $key ]['mmbb_box']['free_gift'] = $kept ? $resolved['free_gift'] : null;
			return;
		}

		$cart->cart_contents[ $key ]['mmbb_box']['free_gift'] = $resolved['free_gift'];

		$cart->cart_contents[ $key ]['data']->set_price( Box_Resolver::to_decimal( $quote['total'] ) );
		$cart->cart_contents[ $key ]['data']->set_weight( (string) $this->weight( $resolved['items'] ) );
		self::apply_item_tax( $cart->cart_contents[ $key ]['data'], $resolved['items'] );
		// A box of downloads or services needs no shipping. Gift wrap is a physical extra.
		$cart->cart_contents[ $key ]['data']->set_virtual( empty( $gift['enabled'] ) && self::all_virtual( $resolved['items'], $resolved['free_gift'] ) );
	}

	/**
	 * The most boxes, up to a limit, whose items are all in stock.
	 *
	 * @param array   $campaign Campaign.
	 * @param array[] $picks    The box's picks.
	 * @param array   $options  Resolve options.
	 * @param string  $key      Cart item key of the line.
	 * @param int     $most     Upper limit.
	 * @return int 0 when not even one box fits.
	 */
	private function most_boxes_in_stock( array $campaign, array $picks, array $options, $key, $most ) {
		$low  = 0;
		$high = (int) $most;
		while ( $low < $high ) {
			$mid = (int) ceil( ( $low + $high ) / 2 );
			if ( null === Box_Resolver::resolve( $campaign, $picks, $options, $key, $mid )['error'] ) {
				$low = $mid;
			} else {
				$high = $mid - 1;
			}
		}
		return $low;
	}

	/**
	 * Tax a one-line box like its items when they all share one tax status and tax class.
	 *
	 * One cart line can carry only one tax class, so a box that mixes classes (say standard and
	 * reduced rate) keeps the container product's own tax settings. Shops that sell such mixes and
	 * need each rate charged should use the "items" cart display, where every item is its own line.
	 *
	 * @param \WC_Product $container The box line's product object.
	 * @param array[]     $items     Resolved items.
	 */
	private static function apply_item_tax( \WC_Product $container, array $items ) {
		$status = null;
		$class  = null;
		foreach ( $items as $item ) {
			$product = wc_get_product( Box_Rules::key( $item['product_id'], $item['variation_id'] ) );
			if ( ! $product instanceof \WC_Product ) {
				return;
			}
			if ( null === $status ) {
				$status = $product->get_tax_status();
				$class  = $product->get_tax_class();
			} elseif ( $status !== $product->get_tax_status() || $class !== $product->get_tax_class() ) {
				return;
			}
		}
		if ( null === $status ) {
			return;
		}
		$container->set_tax_status( $status );
		$container->set_tax_class( $class );
	}

	/**
	 * Whether everything in a box is virtual, so the box needs no shipping.
	 *
	 * @param array[]    $items     Box items.
	 * @param array|null $free_gift Free gift the box earns, when any.
	 * @return bool False for an empty box or when any product is physical or missing.
	 */
	private static function all_virtual( array $items, $free_gift ) {
		$ids = array();
		foreach ( $items as $item ) {
			$ids[] = Box_Rules::key( $item['product_id'], $item['variation_id'] );
		}
		if ( is_array( $free_gift ) && ! empty( $free_gift['product_id'] ) ) {
			$ids[] = (int) $free_gift['product_id'];
		}
		if ( ! $ids ) {
			return false;
		}
		foreach ( $ids as $id ) {
			$product = wc_get_product( $id );
			if ( ! $product instanceof \WC_Product || ! $product->is_virtual() ) {
				return false;
			}
		}
		return true;
	}

	/**
	 * Keep an items-mode gift line at zero, or remove it once the box no longer earns it.
	 *
	 * @param \WC_Cart   $cart       Cart.
	 * @param string     $header_key Header key.
	 * @param array|null $gift       The gift the box earns now.
	 * @return bool Whether a gift line is still in the cart.
	 */
	private function price_gift_line( \WC_Cart $cart, $header_key, $gift ) {
		$kept = false;
		foreach ( $cart->cart_contents as $child_key => $line ) {
			if ( empty( $line['mmbb_free_gift'] ) || ! isset( $line['mmbb_parent'] ) || $line['mmbb_parent'] !== $header_key ) {
				continue;
			}
			if ( ! is_array( $gift ) || $kept || (int) $line['product_id'] !== (int) $gift['product_id'] ) {
				$cart->remove_cart_item( $child_key );
				continue;
			}
			$cart->cart_contents[ $child_key ]['data']->set_price( 0 );
			$kept = true;
		}
		return $kept;
	}

	/**
	 * An item line whose header is gone cannot stay.
	 *
	 * @param \WC_Cart $cart Cart.
	 * @param string   $key  Cart item key.
	 * @param array    $line Cart item.
	 */
	private function check_child( \WC_Cart $cart, $key, array $line ) {
		$parent = $line['mmbb_parent'];
		if ( ! isset( $cart->cart_contents[ $parent ]['mmbb_box'] ) ) {
			$cart->remove_cart_item( $key );
		}
	}

	/**
	 * Remove a box line and tell the shopper why.
	 *
	 * @param \WC_Cart $cart Cart.
	 * @param string   $key  Cart item key.
	 * @param array    $line Cart item.
	 * @param string   $code Error code from Box_Text.
	 */
	private function drop( \WC_Cart $cart, $key, array $line, $code ) {
		$error = Box_Text::error( $code );
		$name  = isset( $line['data'] ) && $line['data'] instanceof \WC_Product ? $line['data']->get_name() : __( 'Your box', 'productboxes-mix-and-match-box-builder' );
		wc_add_notice(
			sprintf(
				/* translators: 1: box name, 2: the reason, a sentence */
				__( '%1$s was removed from your cart. %2$s', 'productboxes-mix-and-match-box-builder' ),
				$name,
				$error['message']
			),
			'error'
		);
		$cart->remove_cart_item( $key );
	}

	/**
	 * The picks a header's child lines currently hold.
	 *
	 * @param \WC_Cart $cart       Cart.
	 * @param string   $header_key Header key.
	 * @return array[]
	 */
	private function picks_from_children( \WC_Cart $cart, $header_key ) {
		$picks = array();
		foreach ( $cart->cart_contents as $line ) {
			if ( isset( $line['mmbb_parent'] ) && $line['mmbb_parent'] === $header_key && empty( $line['mmbb_free_gift'] ) ) {
				$picks[] = array(
					'product_id'   => (int) $line['product_id'],
					'variation_id' => (int) $line['variation_id'],
					'qty'          => (int) $line['quantity'],
				);
			}
		}
		return $picks;
	}

	/**
	 * Whether the child lines still hold exactly the header's items.
	 *
	 * @param array[] $expected Items stored on the header.
	 * @param array[] $actual   Picks read from the child lines.
	 * @return bool
	 */
	private function children_match( array $expected, array $actual ) {
		$flatten = static function ( array $rows ) {
			$map = array();
			foreach ( Box_Rules::merge( $rows ) as $row ) {
				$map[ Box_Rules::key( $row['product_id'], $row['variation_id'] ) ] = $row['qty'];
			}
			ksort( $map );
			return $map;
		};
		return $flatten( $expected ) === $flatten( $actual );
	}

	/**
	 * Give each child line its share of the discounted price.
	 *
	 * The discounted item total is split in proportion to line subtotals, and the last line
	 * takes the rounding remainder so the lines add up to the quote.
	 *
	 * @param \WC_Cart $cart       Cart.
	 * @param string   $header_key Header key.
	 * @param array[]  $items      Priced items.
	 * @param array    $quote      Quote.
	 */
	private function price_children( \WC_Cart $cart, $header_key, array $items, array $quote ) {
		$target     = (int) $quote['subtotal'] - (int) $quote['discount'];
		$subtotal   = max( 1, (int) $quote['subtotal'] );
		$remaining  = $target;
		$cumulative = 0;
		$unit_of    = array();
		$last       = count( $items ) - 1;
		foreach ( $items as $index => $item ) {
			$line_subtotal = $item['unit_price_minor'] * $item['qty'];
			$cumulative   += $line_subtotal;
			$allocated     = $target - $remaining;
			$share         = $index === $last ? $remaining : (int) floor( $cumulative * $target / $subtotal + 0.5 ) - $allocated;
			$remaining    -= $share;
			$unit_of[ Box_Rules::key( $item['product_id'], $item['variation_id'] ) ] = $share / max( 1, $item['qty'] );
		}

		$decimals = wc_get_price_decimals();
		foreach ( $cart->cart_contents as $child_key => $line ) {
			if ( ! isset( $line['mmbb_parent'] ) || $line['mmbb_parent'] !== $header_key || ! empty( $line['mmbb_free_gift'] ) ) {
				continue;
			}
			$id = Box_Rules::key( (int) $line['product_id'], (int) $line['variation_id'] );
			if ( isset( $unit_of[ $id ] ) ) {
				$cart->cart_contents[ $child_key ]['data']->set_price( (string) ( $unit_of[ $id ] / pow( 10, $decimals ) ) );
			}
		}
	}

	/**
	 * Combined weight of a box's items.
	 *
	 * @param array[] $items Box items.
	 * @return float
	 */
	private function weight( array $items ) {
		$weight = 0.0;
		foreach ( $items as $item ) {
			$product = wc_get_product( Box_Rules::key( $item['product_id'], $item['variation_id'] ) );
			if ( $product instanceof \WC_Product && '' !== (string) $product->get_weight() ) {
				$weight += (float) $product->get_weight() * (int) $item['qty'];
			}
		}
		return $weight;
	}

	/**
	 * Lines shown under the product name in the classic cart, the mini cart and the Cart block.
	 *
	 * @param array $item_data Rows so far.
	 * @param array $cart_item Cart item.
	 * @return array
	 */
	public function item_data( $item_data, $cart_item ) {
		if ( isset( $cart_item['mmbb_parent'] ) && ! isset( $cart_item['mmbb_box'] ) ) {
			$parent = function_exists( 'WC' ) && WC()->cart instanceof \WC_Cart ? WC()->cart->get_cart_item( $cart_item['mmbb_parent'] ) : array();
			if ( ! empty( $parent['data'] ) ) {
				$item_data[] = array(
					'key'   => ! empty( $cart_item['mmbb_free_gift'] ) ? __( 'Free gift with', 'productboxes-mix-and-match-box-builder' ) : __( 'Part of', 'productboxes-mix-and-match-box-builder' ),
					'value' => $parent['data']->get_name(),
				);
			}
			return $item_data;
		}
		if ( ! isset( $cart_item['mmbb_box'] ) || ! is_array( $cart_item['mmbb_box'] ) || empty( $cart_item['mmbb_box']['items'] ) ) {
			return $item_data;
		}

		$box   = $cart_item['mmbb_box'];
		$quote = isset( $box['quote'] ) && is_array( $box['quote'] ) ? $box['quote'] : array();
		$rows  = array(
			__( 'Contents', 'productboxes-mix-and-match-box-builder' ) => Box_Text::contents( $box['items'] ),
			__( 'Box discount', 'productboxes-mix-and-match-box-builder' ) => $quote ? Box_Text::discount( $quote ) : '',
		);
		if ( ! empty( $box['gift']['enabled'] ) && ! empty( $quote['fee'] ) ) {
			$rows[ __( 'Gift wrap', 'productboxes-mix-and-match-box-builder' ) ] = Box_Text::money( $quote['fee'] );
		}
		if ( ! empty( $box['gift']['to'] ) ) {
			$rows[ __( 'Gift to', 'productboxes-mix-and-match-box-builder' ) ] = $box['gift']['to'];
		}
		if ( ! empty( $box['gift']['from'] ) ) {
			$rows[ __( 'Gift from', 'productboxes-mix-and-match-box-builder' ) ] = $box['gift']['from'];
		}
		if ( ! empty( $box['gift']['message'] ) ) {
			$rows[ __( 'Gift message', 'productboxes-mix-and-match-box-builder' ) ] = $box['gift']['message'];
		}
		if ( ! empty( $box['gift']['hide_prices'] ) ) {
			$rows[ __( 'Packing slip', 'productboxes-mix-and-match-box-builder' ) ] = __( 'Prices hidden', 'productboxes-mix-and-match-box-builder' );
		}
		if ( ! empty( $box['quiz_answers']['labels'] ) && is_array( $box['quiz_answers']['labels'] ) ) {
			$rows[ __( 'Your answers', 'productboxes-mix-and-match-box-builder' ) ] = Box_Text::answers( $box['quiz_answers']['labels'] );
		}
		if ( ! empty( $box['free_gift']['name'] ) ) {
			$rows[ __( 'Free gift', 'productboxes-mix-and-match-box-builder' ) ] = $box['free_gift']['name'];
		}
		if ( $quote ) {
			$rows[ __( 'Next discount', 'productboxes-mix-and-match-box-builder' ) ] = Box_Text::nudge( $quote );
		}

		foreach ( $rows as $label => $value ) {
			if ( '' !== (string) $value ) {
				$item_data[] = array(
					'key'   => $label,
					'value' => $value,
				);
			}
		}

		// The Cart and Checkout blocks have no slot for links, but they render item data as sanitised HTML.
		$key       = isset( $cart_item['key'] ) ? (string) $cart_item['key'] : '';
		$store_api = $this->store_api > 0 || ( '' !== $key && $key === $this->store_api_item );
		// One use only, so a classic cart later in the same request does not get a second link.
		$this->store_api_item = '';
		$edit_url             = $store_api ? $this->edit_url( $cart_item, $key ) : '';
		if ( '' !== $edit_url ) {
			$item_data[] = array(
				'key'   => '',
				'value' => sprintf(
					'<a class="mmbb-edit-box" href="%1$s">%2$s</a>',
					esc_url( $edit_url ),
					esc_html__( 'Edit box', 'productboxes-mix-and-match-box-builder' )
				),
			);
		}
		return $item_data;
	}

	/**
	 * Note that a Store API request (live, or preloaded into a Cart block page) is running.
	 *
	 * @param mixed            $response Response so far, passed through.
	 * @param array            $handler  Route handler.
	 * @param \WP_REST_Request $request  Request.
	 * @return mixed
	 */
	public function enter_store_api( $response, $handler, $request ) {
		if ( self::is_store_api_route( $request ) ) {
			++$this->store_api;
		}
		return $response;
	}

	/**
	 * The Store API request has finished.
	 *
	 * @param mixed            $response Response, passed through.
	 * @param array            $handler  Route handler.
	 * @param \WP_REST_Request $request  Request.
	 * @return mixed
	 */
	public function leave_store_api( $response, $handler, $request ) {
		if ( self::is_store_api_route( $request ) && $this->store_api > 0 ) {
			--$this->store_api;
		}
		return $response;
	}

	/**
	 * Remember which line the Store API is shaping; its item data follows its images.
	 *
	 * @param array  $images        Images, passed through.
	 * @param array  $cart_item     Cart item.
	 * @param string $cart_item_key Cart item key.
	 * @return array
	 */
	public function mark_store_api_item( $images, $cart_item, $cart_item_key ) {
		$this->store_api_item = (string) $cart_item_key;
		return $images;
	}

	/**
	 * Whether a REST request targets the Store API.
	 *
	 * @param mixed $request Request.
	 * @return bool
	 */
	private static function is_store_api_route( $request ) {
		return $request instanceof \WP_REST_Request && 0 === strpos( $request->get_route(), '/wc/store/' );
	}

	/**
	 * The address of the builder page that reopens a box, or an empty string.
	 *
	 * @param array $box Box data.
	 * @return string
	 */
	private function builder_url( array $box ) {
		$campaign = ( new Campaign_Repository() )->find( isset( $box['campaign_id'] ) ? (int) $box['campaign_id'] : 0 );
		$page     = $campaign ? Placement::page( $campaign ) : null;
		$page_id  = $page ? (int) $page->ID : 0;
		if ( $page_id < 1 || 'publish' !== get_post_status( $page_id ) ) {
			$page_id = (int) Settings::get( 'default_page_id' );
		}
		if ( $page_id < 1 || 'publish' !== get_post_status( $page_id ) ) {
			return '';
		}
		return (string) get_permalink( $page_id );
	}

	/**
	 * "Edit box" link in the classic cart, carrying a nonce that the builder checks before preloading.
	 *
	 * @param array  $cart_item     Cart item.
	 * @param string $cart_item_key Cart item key.
	 */
	public function edit_link( $cart_item, $cart_item_key ) {
		$url = $this->edit_url( $cart_item, (string) $cart_item_key );
		if ( '' === $url ) {
			return;
		}
		printf(
			' <a class="mmbb-edit-box" href="%1$s">%2$s</a>',
			esc_url( $url ),
			esc_html__( 'Edit box', 'productboxes-mix-and-match-box-builder' )
		);
	}

	/**
	 * The builder address that reopens a box line, with the nonce the builder checks, or ''.
	 *
	 * @param array  $cart_item     Cart item.
	 * @param string $cart_item_key Cart item key.
	 * @return string
	 */
	private function edit_url( array $cart_item, $cart_item_key ) {
		if ( ! Settings::get( 'edit_from_cart' ) || empty( $cart_item['mmbb_box'] ) || ! is_array( $cart_item['mmbb_box'] ) || '' === $cart_item_key ) {
			return '';
		}
		// A frequently-bought-together box is built on a product page, not in a builder, so it has nothing to reopen.
		if ( ! empty( $cart_item['mmbb_box']['anchor'] ) ) {
			return '';
		}
		// A quiz box is the answer to a quiz, so there is no builder to reopen.
		if ( ! empty( $cart_item['mmbb_box']['quiz_answers'] ) ) {
			return '';
		}
		$url = $this->builder_url( $cart_item['mmbb_box'] );
		if ( '' === $url ) {
			return '';
		}
		// Not wp_nonce_url(): it HTML-escapes, and the Store API needs the raw address.
		return add_query_arg(
			array(
				'mmbb_edit'       => rawurlencode( $cart_item_key ),
				'mmbb_edit_nonce' => wp_create_nonce( Add_To_Cart::EDIT_NONCE_ACTION ),
			),
			$url
		);
	}

	/**
	 * Keep product coupons (percent, fixed product) off box lines unless the merchant allows them.
	 *
	 * @param bool                              $valid   Whether the coupon applies to this product.
	 * @param \WC_Product                       $product Product.
	 * @param \WC_Coupon                        $coupon  Coupon.
	 * @param array|\WC_Order_Item_Product|null $values  Cart item or order item, when there is one.
	 * @return bool
	 */
	public function coupon_valid_for_product( $valid, $product, $coupon, $values = null ) {
		if ( ! $valid ) {
			return $valid;
		}
		$allowed = self::coupons_allowed( $values );
		return null === $allowed ? $valid : $allowed;
	}

	/**
	 * Keep cart coupons (fixed cart) off box lines unless the merchant allows them.
	 *
	 * WooCommerce skips `woocommerce_coupon_is_valid_for_product` for cart coupons, because
	 * `WC_Coupon::is_valid_for_cart()` is true for them, so they are filtered out here instead.
	 * The coupon's amount is then spread over the other lines only.
	 *
	 * @param array      $items  Items the coupon will discount, each with the cart or order line in `object`.
	 * @param \WC_Coupon $coupon Coupon.
	 * @return array
	 */
	public function coupon_items_to_apply( $items, $coupon ) {
		unset( $coupon );
		if ( ! is_array( $items ) ) {
			return $items;
		}
		$kept = array();
		foreach ( $items as $item ) {
			$line = is_object( $item ) && isset( $item->object ) ? $item->object : null;
			if ( false !== self::coupons_allowed( $line ) ) {
				$kept[] = $item;
			}
		}
		return $kept;
	}

	/**
	 * Whether coupons may discount a line of a box.
	 *
	 * @param mixed $line Cart item array or order item.
	 * @return bool|null Null when the line is not part of a box.
	 */
	public static function coupons_allowed( $line ) {
		$campaign_id = self::box_campaign_id( $line );
		if ( null === $campaign_id ) {
			return null;
		}
		$campaign = $campaign_id > 0 ? ( new Campaign_Repository() )->find( $campaign_id ) : null;
		return $campaign && isset( $campaign['config']['box']['allow_coupons'] )
			? (bool) $campaign['config']['box']['allow_coupons']
			: (bool) Settings::get( 'allow_coupons' );
	}

	/**
	 * The campaign a cart or order line's box belongs to.
	 *
	 * @param mixed $line Cart item array or order item.
	 * @return int|null Campaign id, 0 when the box is part of no known campaign, null when the line is not part of a box.
	 */
	private static function box_campaign_id( $line ) {
		if ( is_array( $line ) ) {
			if ( ! isset( $line['mmbb_box'] ) && ! isset( $line['mmbb_parent'] ) ) {
				return null;
			}
			$box = isset( $line['mmbb_box'] ) && is_array( $line['mmbb_box'] ) ? $line['mmbb_box'] : array();
			if ( isset( $line['mmbb_parent'] ) ) {
				$parent = function_exists( 'WC' ) && WC()->cart instanceof \WC_Cart ? WC()->cart->get_cart_item( $line['mmbb_parent'] ) : array();
				$box    = isset( $parent['mmbb_box'] ) && is_array( $parent['mmbb_box'] ) ? $parent['mmbb_box'] : array();
			}
			return isset( $box['campaign_id'] ) ? (int) $box['campaign_id'] : 0;
		}
		if ( ! $line instanceof \WC_Order_Item_Product ) {
			return null;
		}

		// An order: the box line keeps the box, an items-mode item points at its box line's cart key.
		$json = (string) $line->get_meta( Order_Boxes::META_BOX );
		if ( '' === $json ) {
			$parent_key = (string) $line->get_meta( 'mmbb_box_parent' );
			if ( '' === $parent_key ) {
				return $line->get_meta( Order_Boxes::META_PART ) ? 0 : null;
			}
			$order = $line->get_order();
			foreach ( $order instanceof \WC_Order ? $order->get_items() : array() as $item ) {
				if ( (string) $item->get_meta( 'mmbb_box_key' ) === $parent_key ) {
					$json = (string) $item->get_meta( Order_Boxes::META_BOX );
					break;
				}
			}
		}
		$box = '' !== $json ? json_decode( $json, true ) : null;
		return is_array( $box ) && isset( $box['campaign_id'] ) ? (int) $box['campaign_id'] : 0;
	}

	/**
	 * Items-mode lines show their quantity as text: the header and its items change together.
	 *
	 * @param string $quantity      Quantity markup.
	 * @param string $cart_item_key Cart item key.
	 * @param array  $cart_item     Cart item.
	 * @return string
	 */
	public function lock_quantity( $quantity, $cart_item_key, $cart_item ) {
		if ( self::is_locked( $cart_item ) ) {
			return esc_html( (string) (int) $cart_item['quantity'] );
		}
		return $quantity;
	}

	/**
	 * The Cart and Checkout blocks follow the same rule.
	 *
	 * @param bool        $editable  Whether the quantity can change.
	 * @param \WC_Product $product   Product.
	 * @param array|null  $cart_item Cart item.
	 * @return bool
	 */
	public function quantity_editable( $editable, $product, $cart_item = null ) {
		return is_array( $cart_item ) && self::is_locked( $cart_item ) ? false : $editable;
	}

	/**
	 * Item lines cannot be removed one by one; remove the header instead.
	 *
	 * @param string $link          Remove link markup.
	 * @param string $cart_item_key Cart item key.
	 * @return string
	 */
	public function hide_child_remove_link( $link, $cart_item_key ) {
		$line = function_exists( 'WC' ) && WC()->cart instanceof \WC_Cart ? WC()->cart->get_cart_item( $cart_item_key ) : array();
		return ! empty( $line['mmbb_parent'] ) ? '' : $link;
	}

	/**
	 * Removing a header removes its item lines.
	 *
	 * @param string   $cart_item_key Removed key.
	 * @param \WC_Cart $cart          Cart.
	 */
	public function remove_children( $cart_item_key, $cart ) {
		$removed = isset( $cart->removed_cart_contents[ $cart_item_key ] ) ? $cart->removed_cart_contents[ $cart_item_key ] : array();
		if ( empty( $removed['mmbb_box']['mode'] ) || 'items' !== $removed['mmbb_box']['mode'] ) {
			return;
		}
		foreach ( $cart->cart_contents as $key => $line ) {
			if ( isset( $line['mmbb_parent'] ) && $line['mmbb_parent'] === $cart_item_key ) {
				$cart->remove_cart_item( $key );
			}
		}
	}

	/**
	 * Whether a line belongs to an items-mode box.
	 *
	 * @param array $cart_item Cart item.
	 * @return bool
	 */
	private static function is_locked( array $cart_item ) {
		return isset( $cart_item['mmbb_parent'] ) || ( isset( $cart_item['mmbb_box']['mode'] ) && 'items' === $cart_item['mmbb_box']['mode'] );
	}

	/** Tell the Cart block about box lines through Store API extension data. */
	public function register_store_api_data() {
		if ( ! function_exists( 'woocommerce_store_api_register_endpoint_data' ) ) {
			return;
		}
		woocommerce_store_api_register_endpoint_data(
			array(
				'endpoint'        => 'cart-item',
				'namespace'       => 'mmbb',
				'data_callback'   => array( $this, 'store_api_data' ),
				'schema_callback' => array( $this, 'store_api_schema' ),
				'schema_type'     => ARRAY_A,
			)
		);
	}

	/**
	 * Extension data for one cart item.
	 *
	 * @param array $cart_item Cart item.
	 * @return array
	 */
	public function store_api_data( $cart_item ) {
		$box = isset( $cart_item['mmbb_box'] ) && is_array( $cart_item['mmbb_box'] ) ? $cart_item['mmbb_box'] : null;
		return array(
			'is_box'   => null !== $box,
			'edit_url' => null !== $box && isset( $cart_item['key'] ) ? $this->edit_url( $cart_item, (string) $cart_item['key'] ) : '',
		);
	}

	/**
	 * Schema for the extension data.
	 *
	 * @return array
	 */
	public function store_api_schema() {
		return array(
			'is_box'   => array(
				'description' => __( 'Whether this line is a ProductBoxes box.', 'productboxes-mix-and-match-box-builder' ),
				'type'        => 'boolean',
				'context'     => array( 'view', 'edit' ),
				'readonly'    => true,
			),
			'edit_url' => array(
				'description' => __( 'Builder page address for editing the box.', 'productboxes-mix-and-match-box-builder' ),
				'type'        => 'string',
				'context'     => array( 'view', 'edit' ),
				'readonly'    => true,
			),
		);
	}
}
