<?php
/**
 * The storefront's add-to-cart endpoint: `?wc-ajax=mmbb_add_box`.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Cart;

use MixMax\BoxBuilder\Campaigns\Campaign_Repository;
use MixMax\BoxBuilder\Settings\Settings;
use MixMax\BoxBuilder\Storefront\Quiz_Result;

defined( 'ABSPATH' ) || exit;

/** Validates a box on the server and adds it to the cart as one priced line (or a box plus its items). */
final class Add_To_Cart {
	/** Nonce action for the endpoint. */
	const NONCE_ACTION = 'mmbb_add_box';

	/** Nonce action for the cart's "Edit box" link. */
	const EDIT_NONCE_ACTION = 'mmbb_edit_box';

	/** Longest gift message kept, in characters. */
	const MAX_MESSAGE = 200;

	/** Most characters of a To or From name on a gift note. */
	const MAX_NAME = 40;

	/** Register the WooCommerce AJAX action. */
	public function register() {
		add_action( 'wc_ajax_mmbb_add_box', array( $this, 'handle_add' ) );
	}

	/**
	 * Endpoint URLs for the storefront script.
	 *
	 * @return array { add_box }.
	 */
	public static function endpoints() {
		return array(
			'add_box' => \WC_AJAX::get_endpoint( 'mmbb_add_box' ),
		);
	}

	/** Add a box to the cart. */
	public function handle_add() {
		// 1. Nonce. A page cached past its nonce gets `mmbb_nonce_expired` and asks the shopper to reload.
		if ( ! check_ajax_referer( self::NONCE_ACTION, 'nonce', false ) ) {
			$this->fail( 'mmbb_nonce_expired' );
		}
		if ( ! Settings::get( 'enabled' ) ) {
			$this->fail( 'campaign_unavailable' );
		}

		if ( ! function_exists( 'WC' ) || ! function_exists( 'wc_load_cart' ) ) {
			$this->fail( 'cart_unavailable' );
		}
		if ( ! WC()->cart instanceof \WC_Cart ) {
			wc_load_cart();
		}
		if ( ! WC()->cart instanceof \WC_Cart ) {
			$this->fail( 'cart_unavailable' );
		}

		// 2. Campaign.
		$campaign_id = isset( $_POST['campaign_id'] ) ? absint( wp_unslash( $_POST['campaign_id'] ) ) : 0; // phpcs:ignore WordPress.Security.NonceVerification.Missing -- Verified by check_ajax_referer() above.
		$campaign    = ( new Campaign_Repository() )->find( $campaign_id );
		if ( ! $campaign ) {
			$this->fail( 'campaign_not_found' );
		}

		// 3 and 4. Picks, rules, stock, and the quote from WooCommerce prices.
		$edit_key = $this->edit_key( $campaign_id );
		if ( false === $edit_key ) {
			$this->fail( 'invalid_box' );
		}
		$gift = $this->read_gift( $campaign['config'] );
		// The product page a frequently-bought-together box was built on. Other boxes ignore it.
		$anchor   = 'fbt' === $campaign['config']['type'] && isset( $_POST['anchor'] ) ? absint( wp_unslash( $_POST['anchor'] ) ) : 0; // phpcs:ignore WordPress.Security.NonceVerification.Missing -- Verified above.
		$resolved = Box_Resolver::resolve(
			$campaign,
			$this->read_items(),
			array(
				'size'      => isset( $_POST['size'] ) ? absint( wp_unslash( $_POST['size'] ) ) : 0, // phpcs:ignore WordPress.Security.NonceVerification.Missing -- Verified above.
				'gift_wrap' => $gift['enabled'],
				'anchor'    => $anchor,
				'quiz'      => $this->read_quiz( $campaign['config'] ),
			),
			$edit_key
		);
		if ( null !== $resolved['error'] ) {
			$this->fail( $resolved['error'] );
		}

		$box         = $this->build_box( $campaign, $resolved, $gift, $anchor );
		$box['mode'] = 'items' === Settings::get( 'cart_display' ) ? 'items' : 'bundle';

		$container_id = Container_Products::ensure( $campaign['id'] );
		if ( is_wp_error( $container_id ) || (int) $container_id < 1 ) {
			$this->fail( 'cart_unavailable' );
		}

		// WooCommerce recalculates after every add/remove. Assemble all related lines first.
		$previous = WC()->cart->cart_contents;
		$removed  = WC()->cart->removed_cart_contents;
		$added    = Cart_Lines::while_assembling(
			static function () use ( $container_id, $box, $edit_key ) {
				if ( '' !== $edit_key ) {
					Cart_Lines::remove_box( $edit_key );
				}
				$data = array( 'mmbb_box' => $box );
				if ( 'items' === $box['mode'] ) {
					// Each items-mode header owns one complete set of child lines.
					$data['mmbb_instance'] = wp_generate_uuid4();
				}
				$key = Container_Products::while_allowed(
					static function () use ( $container_id, $data ) {
						return WC()->cart->add_to_cart( (int) $container_id, 1, 0, array(), $data );
					}
				);
				return $key && ( 'items' !== $box['mode'] || Cart_Lines::add_children( $key, $box ) ) ? $key : false;
			}
		);
		if ( ! $added ) {
			// A failed update must preserve the shopper's original box.
			WC()->cart->cart_contents         = $previous;
			WC()->cart->removed_cart_contents = $removed;
			WC()->cart->calculate_totals();
			$this->fail( 'invalid_box' );
		}

		WC()->cart->calculate_totals();
		if ( \MixMax\BoxBuilder\Analytics\Collector::enabled() ) {
			$session = isset( $_POST['analytics_session'] ) ? sanitize_key( wp_unslash( $_POST['analytics_session'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Missing -- Verified above.
			if ( ! preg_match( '/^[a-f0-9]{32}$/', $session ) ) {
				$session = md5( wp_generate_password( 64, true, true ) );
			}
			// Like the other builder events, this does not bust the report cache.
			\MixMax\BoxBuilder\Analytics\Collector::insert(
				array(
					'campaign_id' => $campaign_id,
					'event'       => 'add_to_cart',
				),
				\MixMax\BoxBuilder\Analytics\Collector::session_hash( $session )
			);
		}

		wp_send_json_success(
			array(
				'cart_url'  => wc_get_cart_url(),
				'cart_hash' => WC()->cart->get_cart_hash(),
			)
		);
	}

	/**
	 * The data stored on the cart line.
	 *
	 * @param array $campaign Campaign.
	 * @param array $resolved Result of Box_Resolver::resolve().
	 * @param array $gift     { enabled, message }.
	 * @param int   $anchor   Product page a frequently-bought-together box was built on, or 0.
	 * @return array
	 */
	private function build_box( array $campaign, array $resolved, array $gift, $anchor = 0 ) {
		$size = 'fixed' === $campaign['config']['type'] && isset( $resolved['quote']['tier']['qty'] ) ? (int) $resolved['quote']['tier']['qty'] : 0;

		$sorted = $resolved['items'];
		usort(
			$sorted,
			static function ( $a, $b ) {
				return Box_Rules::key( $a['product_id'], $a['variation_id'] ) <=> Box_Rules::key( $b['product_id'], $b['variation_id'] );
			}
		);
		$hash_source = array();
		foreach ( $sorted as $item ) {
			$hash_source[] = array( $item['product_id'], $item['variation_id'], $item['qty'] );
		}
		$quiz = ! empty( $resolved['quiz'] ) ? $resolved['quiz'] : null;

		$box = array(
			'campaign_id' => (int) $campaign['id'],
			'items'       => $resolved['items'],
			'size'        => $size,
			'gift'        => $gift,
			'quote'       => $resolved['quote'],
			'free_gift'   => $resolved['free_gift'],
			'hash'        => md5( wp_json_encode( null === $quiz ? array( $campaign['id'], $hash_source, $size, $gift ) : array( $campaign['id'], $hash_source, $size, $gift, $quiz['ids'] ) ) ),
		);
		if ( null !== $quiz ) {
			// What was asked and shown, as it was then: the answers' ids and labels, and the products of the result.
			$box['quiz_answers'] = $quiz;
		}
		if ( 'fbt' === $campaign['config']['type'] ) {
			// The cart checks the box against this page's item again whenever it reprices.
			$box['anchor'] = (int) $anchor;
		}
		return $box;
	}

	/**
	 * Read the picked items. Only whole numbers are kept, and prices are never read.
	 *
	 * @return array[] List of { product_id, variation_id, qty }.
	 */
	private function read_items() {
		$raw = isset( $_POST['items'] ) && is_array( $_POST['items'] ) ? wp_unslash( $_POST['items'] ) : array(); // phpcs:ignore WordPress.Security.NonceVerification.Missing,WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Verified above; every field is cast with absint() below.
		$out = array();
		foreach ( array_slice( $raw, 0, 100 ) as $row ) {
			if ( ! is_array( $row ) ) {
				continue;
			}
			$out[] = array(
				'product_id'   => isset( $row['product_id'] ) ? absint( $row['product_id'] ) : 0,
				'variation_id' => isset( $row['variation_id'] ) ? absint( $row['variation_id'] ) : 0,
				'qty'          => isset( $row['qty'] ) ? absint( $row['qty'] ) : 0,
			);
		}
		return $out;
	}

	/**
	 * Read a quiz's answers: one answer id per question, in order. Other boxes have none.
	 *
	 * @param array $config Campaign config.
	 * @return string[]
	 */
	private function read_quiz( array $config ) {
		if ( 'quiz' !== $config['type'] ) {
			return array();
		}
		$raw = isset( $_POST['quiz'] ) && is_array( $_POST['quiz'] ) ? wp_unslash( $_POST['quiz'] ) : array(); // phpcs:ignore WordPress.Security.NonceVerification.Missing,WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Verified above; every answer is sanitized by read_answers().
		return Quiz_Result::read_answers( $raw );
	}

	/**
	 * Read the gift options, keeping only what the campaign offers.
	 *
	 * @param array $config Campaign config.
	 * @return array { enabled: bool, message: string, to: string, from: string, hide_prices: bool }.
	 */
	private function read_gift( array $config ) {
		$raw = isset( $_POST['gift'] ) && is_array( $_POST['gift'] ) ? wp_unslash( $_POST['gift'] ) : array(); // phpcs:ignore WordPress.Security.NonceVerification.Missing,WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Verified above; each field is sanitized below.

		$wants_wrap = isset( $raw['enabled'] ) && rest_sanitize_boolean( $raw['enabled'] );
		$message    = '';
		if ( ! empty( $config['extras']['gift_message'] ) && isset( $raw['message'] ) && is_scalar( $raw['message'] ) ) {
			$message = mb_substr( sanitize_textarea_field( (string) $raw['message'] ), 0, self::MAX_MESSAGE );
		}
		$note  = isset( $config['extras']['gift_note'] ) ? $config['extras']['gift_note'] : array();
		$names = ! empty( $config['extras']['gift_message'] ) && ! empty( $note['names'] );
		$name  = static function ( $key ) use ( $raw, $names ) {
			if ( ! $names || ! isset( $raw[ $key ] ) || ! is_scalar( $raw[ $key ] ) ) {
				return '';
			}
			return mb_substr( sanitize_text_field( (string) $raw[ $key ] ), 0, self::MAX_NAME );
		};
		return array(
			'enabled'     => $wants_wrap && ! empty( $config['extras']['gift_wrap']['enabled'] ),
			'message'     => $message,
			'to'          => $name( 'to' ),
			'from'        => $name( 'from' ),
			'hide_prices' => ! empty( $note['hide_prices'] ) && isset( $raw['hide_prices'] ) && rest_sanitize_boolean( $raw['hide_prices'] ),
		);
	}

	/**
	 * The cart item key being edited, when it is a box line of this cart.
	 *
	 * @param int $campaign_id Campaign being edited.
	 * @return string|false False for an invalid edit; empty for a new box.
	 */
	private function edit_key( $campaign_id ) {
		$key = isset( $_POST['edit_key'] ) ? sanitize_key( wp_unslash( $_POST['edit_key'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Missing -- Verified above.
		if ( '' === $key || ! WC()->cart instanceof \WC_Cart ) {
			return '';
		}
		$line = WC()->cart->get_cart_item( $key );
		return Settings::get( 'edit_from_cart' ) && ! empty( $line['mmbb_box'] ) && (int) $line['mmbb_box']['campaign_id'] === (int) $campaign_id ? $key : false;
	}

	/**
	 * Send an error and stop.
	 *
	 * @param string $code Error code.
	 */
	private function fail( $code ) {
		$error = Box_Text::error( $code );
		wp_send_json_error(
			array(
				'code'    => $error['code'],
				'message' => $error['message'],
			),
			$error['status']
		);
	}
}
