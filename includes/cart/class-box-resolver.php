<?php
/**
 * Turn a shopper's picks into trusted box items: checked against the campaign and priced by WooCommerce.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Cart;

use MixMax\BoxBuilder\Campaigns\Status;
use MixMax\BoxBuilder\Pricing;
use MixMax\BoxBuilder\Quotes;
use MixMax\BoxBuilder\Storefront\Quiz_Matcher;

defined( 'ABSPATH' ) || exit;

/** The server's view of a box. Nothing a browser sends is trusted, least of all a price. */
final class Box_Resolver {
	/**
	 * Check picks and quote the box.
	 *
	 * @param array  $campaign    Campaign from the repository.
	 * @param array  $picks       List of { product_id, variation_id, qty } (raw numbers are fine).
	 * @param array  $options     { size: int, gift_wrap: bool, anchor: int, quiz: string[], quiz_set: int[]|null }. `anchor` is the product page's item, for a
	 *                            frequently-bought-together box. `quiz` is a quiz's answer ids, and `quiz_set` the result a cart line was added with.
	 * @param string $exclude_key Cart item key whose own quantities do not count against stock (an edit or a repricing).
	 * @param int    $multiplier  How many boxes the line holds, for the stock check.
	 * @return array { error: string|null, items: array[], quote: array|null, free_gift: array|null }. `error` is a code from Messages.
	 */
	public static function resolve( array $campaign, array $picks, array $options = array(), $exclude_key = '', $multiplier = 1 ) {
		$fail = static function ( $code ) {
			return array(
				'error'     => $code,
				'items'     => array(),
				'quote'     => null,
				'free_gift' => null,
			);
		};

		if ( ! Status::is_live( $campaign['status'] ) ) {
			return $fail( 'campaign_unavailable' );
		}
		$config = $campaign['config'];

		$rows = Box_Rules::merge( $picks );
		if ( empty( $rows ) ) {
			return $fail( 'empty' );
		}

		// A frequently-bought-together box is the product page's item (the anchor) plus its suggestions.
		$anchor = 0;
		if ( 'fbt' === $config['type'] ) {
			$anchor = isset( $options['anchor'] ) ? (int) $options['anchor'] : 0;
			if ( ! self::has_anchor( $config, $rows, $anchor ) ) {
				return $fail( 'fbt_anchor' );
			}
		}

		// A quiz box is the recommended set for its answers. The picks must come from it.
		$quiz = null;
		if ( 'quiz' === $config['type'] ) {
			$quiz = self::quiz_set( $campaign, $options );
			if ( null === $quiz ) {
				return $fail( 'quiz_answers' );
			}
		}

		$allowed  = null === $quiz ? self::allowed_ids( $config ) : $quiz['set'];
		$in_cart  = self::cart_quantities( $exclude_key );
		$decimals = wc_get_price_decimals();
		$items    = array();

		foreach ( $rows as $row ) {
			$key    = Box_Rules::key( $row['product_id'], $row['variation_id'] );
			$member = $anchor > 0 ? $key === $anchor || Fbt_Suggestions::pool_contains( $config, $anchor, $key ) : in_array( $key, $allowed, true );
			if ( ! $member ) {
				return $fail( 'foreign_product' );
			}

			$product = wc_get_product( $key );
			if ( ! $product instanceof \WC_Product || ! self::is_offerable( $product, $row ) ) {
				return $fail( 'unavailable_product' );
			}
			$items[] = array(
				'product_id'       => $row['variation_id'] > 0 ? (int) $product->get_parent_id() : (int) $product->get_id(),
				'variation_id'     => $row['variation_id'] > 0 ? (int) $product->get_id() : 0,
				'qty'              => (int) $row['qty'],
				'unit_price_minor' => Pricing::to_minor( $product->get_price(), $decimals ),
			);
		}

		$rule_error = Box_Rules::check( $config, $rows );
		if ( null !== $rule_error ) {
			return $fail( $rule_error );
		}

		// Variations may share their parent's stock. Count all picks and cart lines against that owner.
		$stock_needed = array();
		foreach ( $in_cart as $id => $qty ) {
			$product = wc_get_product( $id );
			if ( $product instanceof \WC_Product ) {
				$stock_id                  = (int) $product->get_stock_managed_by_id();
				$stock_needed[ $stock_id ] = ( isset( $stock_needed[ $stock_id ] ) ? $stock_needed[ $stock_id ] : 0 ) + $qty;
			}
		}
		foreach ( $items as $item ) {
			$key                       = Box_Rules::key( $item['product_id'], $item['variation_id'] );
			$product                   = wc_get_product( $key );
			$stock_id                  = (int) $product->get_stock_managed_by_id();
			$stock_needed[ $stock_id ] = ( isset( $stock_needed[ $stock_id ] ) ? $stock_needed[ $stock_id ] : 0 ) + $item['qty'] * max( 1, (int) $multiplier );
		}
		foreach ( $items as $item ) {
			$key     = Box_Rules::key( $item['product_id'], $item['variation_id'] );
			$product = wc_get_product( $key );
			$wanted  = $stock_needed[ (int) $product->get_stock_managed_by_id() ];
			if ( ! $product->is_in_stock() || ! $product->has_enough_stock( $wanted ) ) {
				return $fail( 'out_of_stock' );
			}
		}

		$set_size = null === $quiz ? 0 : count( $quiz['set'] );
		if ( 'curated' === $config['type'] ) {
			$set      = self::curated_rows( $config );
			$set_size = count( $set );
			$picked   = array_flip( array_column( $items, 'product_id' ) );
			foreach ( self::curated_required( $config, $set ) as $parent ) {
				if ( ! isset( $picked[ $parent ] ) ) {
					return $fail( 'missing_required' );
				}
			}
		}

		$quote = Quotes::quote(
			$config,
			$items,
			array(
				'size'      => isset( $options['size'] ) ? (int) $options['size'] : 0,
				'set_size'  => $set_size,
				'gift_wrap' => ! empty( $options['gift_wrap'] ),
			)
		);
		if ( empty( $quote['valid'] ) ) {
			return $fail( self::quote_error( $quote ) );
		}

		$resolved = array(
			'error'     => null,
			'items'     => $items,
			'quote'     => $quote,
			'free_gift' => self::free_gift( $config, $items, $stock_needed, $multiplier ),
		);
		if ( null !== $quiz ) {
			$resolved['quiz'] = $quiz;
		}
		return $resolved;
	}

	/**
	 * The free gift a box has earned, or null. A gift that is gone or out of stock is skipped, not an error.
	 *
	 * @param array   $config       Campaign config.
	 * @param array[] $items        Resolved items.
	 * @param int[]   $stock_needed Units already needed, by stock owner id.
	 * @param int     $multiplier   How many boxes the line holds.
	 * @return array|null { product_id, variation_id, qty, name }.
	 */
	public static function free_gift( array $config, array $items, array $stock_needed = array(), $multiplier = 1 ) {
		$gift = isset( $config['extras']['free_gift'] ) ? $config['extras']['free_gift'] : array();
		if ( empty( $gift['enabled'] ) || empty( $gift['product_id'] ) ) {
			return null;
		}
		$count = 0;
		foreach ( $items as $item ) {
			$count += (int) $item['qty'];
		}
		if ( $count < max( 1, (int) $gift['min_items'] ) ) {
			return null;
		}

		$product = wc_get_product( (int) $gift['product_id'] );
		$row     = array(
			'product_id'   => (int) $gift['product_id'],
			'variation_id' => 0,
		);
		if ( ! $product instanceof \WC_Product || ! self::is_offerable( $product, $row ) ) {
			return null;
		}
		$stock_id = (int) $product->get_stock_managed_by_id();
		$wanted   = ( isset( $stock_needed[ $stock_id ] ) ? $stock_needed[ $stock_id ] : 0 ) + max( 1, (int) $multiplier );
		if ( ! $product->is_in_stock() || ! $product->has_enough_stock( $wanted ) ) {
			return null;
		}

		return array(
			'product_id'   => (int) $product->get_id(),
			'variation_id' => 0,
			'qty'          => 1,
			'name'         => html_entity_decode( $product->get_name(), ENT_QUOTES, 'UTF-8' ),
		);
	}

	/**
	 * Map the pricing engine's first error to a Messages code.
	 *
	 * @param array $quote Quote.
	 * @return string
	 */
	private static function quote_error( array $quote ) {
		$known = array( 'empty', 'below_minimum', 'over_capacity', 'invalid_size', 'wrong_count' );
		$first = isset( $quote['errors'][0] ) ? $quote['errors'][0] : '';
		return in_array( $first, $known, true ) ? $first : 'invalid_box';
	}

	/**
	 * The recommended set behind a quiz box: from the answers, or (for a cart line that is repriced) the
	 * set it was added with, as far as its products can still be bought.
	 *
	 * @param array $campaign Campaign.
	 * @param array $options  Resolve options: `quiz` answer ids, and `quiz_set` product ids for a reprice.
	 * @return array|null { set: int[] product ids, ids: string[] answer ids, labels: string[] answer labels }, or null for invalid answers.
	 */
	private static function quiz_set( array $campaign, array $options ) {
		$config   = $campaign['config'];
		$answers  = isset( $options['quiz'] ) && is_array( $options['quiz'] ) ? array_values( $options['quiz'] ) : array();
		$selected = Quiz_Matcher::selected( $config, $answers );
		if ( null === $selected ) {
			return null;
		}
		if ( isset( $options['quiz_set'] ) && is_array( $options['quiz_set'] ) ) {
			$set = array_keys( Quiz_Matcher::available( $options['quiz_set'] ) );
		} else {
			$set = Quiz_Matcher::result( $config, $answers, (int) $campaign['id'] );
		}
		if ( empty( $set ) ) {
			return null;
		}
		return array_merge( Quiz_Matcher::snapshot( $selected ), array( 'set' => array_map( 'intval', $set ) ) );
	}

	/**
	 * Whether the box holds its page's item: one of the campaign's product pages, once, with a quantity of 1.
	 *
	 * @param array   $config Campaign config.
	 * @param array[] $rows   Merged rows.
	 * @param int     $anchor Product id the picks were made on.
	 * @return bool
	 */
	private static function has_anchor( array $config, array $rows, $anchor ) {
		if ( $anchor < 1 || ! in_array( $anchor, array_map( 'intval', $config['fbt']['anchors'] ), true ) ) {
			return false;
		}
		foreach ( $rows as $row ) {
			if ( (int) $row['product_id'] === $anchor && 0 === (int) $row['variation_id'] ) {
				return 1 === (int) $row['qty'];
			}
		}
		return false;
	}

	/**
	 * The rows of a curated set: each product that can be offered now, with the ids
	 * (the product, or its chosen variations) the shopper picks from. Variations of one
	 * product make one row. The set is full when every row is in the box.
	 *
	 * @param array $config Campaign config.
	 * @return array<int, int[]> Parent product id => offerable ids, in list order.
	 */
	public static function curated_rows( array $config ) {
		$rows = array();
		foreach ( self::allowed_ids( $config ) as $id ) {
			$product = wc_get_product( $id );
			if ( ! $product instanceof \WC_Product ) {
				continue;
			}
			$is_variation = $product->is_type( 'variation' );
			$pick         = array(
				'product_id'   => $is_variation ? (int) $product->get_parent_id() : (int) $product->get_id(),
				'variation_id' => $is_variation ? (int) $product->get_id() : 0,
			);
			if ( self::is_offerable( $product, $pick ) ) {
				$rows[ $pick['product_id'] ][] = (int) $id;
			}
		}
		return $rows;
	}

	/**
	 * The rows of a curated set that can't be left out: a row is required when any of
	 * its ids is. Rows that can't be offered now are not required.
	 *
	 * @param array $config Campaign config.
	 * @param array $rows   From curated_rows().
	 * @return int[] Parent product ids.
	 */
	public static function curated_required( array $config, array $rows ) {
		$required = array_flip( array_map( 'intval', $config['curated']['required'] ) );
		$parents  = array();
		foreach ( $rows as $parent => $ids ) {
			foreach ( $ids as $id ) {
				if ( isset( $required[ $id ] ) ) {
					$parents[] = (int) $parent;
					break;
				}
			}
		}
		return $parents;
	}

	/**
	 * Whether a product can go in a box right now.
	 *
	 * @param \WC_Product $product Product or variation.
	 * @param array       $row     The pick (product_id, variation_id).
	 * @return bool
	 */
	public static function is_offerable( \WC_Product $product, array $row ) {
		if ( 'publish' !== $product->get_status() || ! $product->is_purchasable() || Container_Products::is_container( $product ) ) {
			return false;
		}
		if ( $row['variation_id'] > 0 ) {
			if ( ! $product->is_type( 'variation' ) || (int) $product->get_parent_id() !== (int) $row['product_id'] ) {
				return false;
			}
			$parent = wc_get_product( $product->get_parent_id() );
			return $parent instanceof \WC_Product && 'publish' === $parent->get_status();
		}
		return $product->is_type( 'simple' ) && (int) $product->get_id() === (int) $row['product_id'];
	}

	/**
	 * Every product or variation id the campaign offers.
	 *
	 * @param array $config Campaign config.
	 * @param int   $limit  Most ids to return; -1 (the default) returns all of them. Checks that a
	 *                      pick belongs to the campaign must keep the default.
	 * @return int[]
	 */
	public static function allowed_ids( array $config, $limit = -1 ) {
		$limit    = (int) $limit;
		$products = $config['products'];
		if ( 'fbt' === $config['type'] ) {
			// Its products come from the product page: see Fbt_Suggestions.
			return array();
		}
		if ( 'quiz' === $config['type'] ) {
			// Its products come from the shopper's answers: see Quiz_Matcher.
			return array();
		}
		if ( 'manual' === $products['source'] ) {
			$ids = array_map( 'intval', $products['ids'] );
			return $limit > 0 ? array_slice( $ids, 0, $limit ) : $ids;
		}

		$taxonomy = 'category' === $products['source'] ? 'product_cat' : 'product_tag';
		$slugs    = array();
		foreach ( $products['term_ids'] as $term_id ) {
			$term = get_term( (int) $term_id, $taxonomy );
			if ( $term instanceof \WP_Term ) {
				$slugs[] = $term->slug;
			}
		}
		if ( empty( $slugs ) ) {
			return array();
		}

		$args = array(
			'status' => 'publish',
			'type'   => array( 'simple' ),
			'limit'  => $limit > 0 ? $limit : -1,
			'return' => 'ids',
		);
		if ( 'product_cat' === $taxonomy ) {
			$args['category'] = $slugs;
		} else {
			$args['tag'] = $slugs;
		}
		return array_map( 'intval', wc_get_products( $args ) );
	}

	/**
	 * Units of each product already in the cart, by product or variation id.
	 *
	 * Bundled boxes count their items times the line quantity. Item-mode headers are skipped,
	 * because their children are ordinary lines.
	 *
	 * @param string $exclude_key Cart item key to leave out, with its children.
	 * @return int[]
	 */
	public static function cart_quantities( $exclude_key = '' ) {
		$totals = array();
		if ( ! function_exists( 'WC' ) || ! WC()->cart instanceof \WC_Cart ) {
			return $totals;
		}
		foreach ( WC()->cart->get_cart() as $key => $line ) {
			if ( '' !== $exclude_key && ( $key === $exclude_key || ( isset( $line['mmbb_parent'] ) && $line['mmbb_parent'] === $exclude_key ) ) ) {
				continue;
			}
			$line_qty = isset( $line['quantity'] ) ? (int) $line['quantity'] : 0;
			if ( isset( $line['mmbb_box'] ) && is_array( $line['mmbb_box'] ) ) {
				if ( isset( $line['mmbb_box']['mode'] ) && 'items' === $line['mmbb_box']['mode'] ) {
					continue;
				}
				$box_items = (array) $line['mmbb_box']['items'];
				if ( ! empty( $line['mmbb_box']['free_gift'] ) && is_array( $line['mmbb_box']['free_gift'] ) ) {
					$box_items[] = $line['mmbb_box']['free_gift'];
				}
				foreach ( $box_items as $item ) {
					$id            = Box_Rules::key( (int) $item['product_id'], (int) $item['variation_id'] );
					$totals[ $id ] = ( isset( $totals[ $id ] ) ? $totals[ $id ] : 0 ) + (int) $item['qty'] * $line_qty;
				}
				continue;
			}
			$id            = Box_Rules::key( isset( $line['product_id'] ) ? (int) $line['product_id'] : 0, isset( $line['variation_id'] ) ? (int) $line['variation_id'] : 0 );
			$totals[ $id ] = ( isset( $totals[ $id ] ) ? $totals[ $id ] : 0 ) + $line_qty;
		}
		return $totals;
	}

	/**
	 * Convert minor units to the decimal number WooCommerce prices use.
	 *
	 * @param int $minor Amount in minor units.
	 * @return float
	 */
	public static function to_decimal( $minor ) {
		$decimals = wc_get_price_decimals();
		return round( (int) $minor / pow( 10, $decimals ), $decimals );
	}
}
