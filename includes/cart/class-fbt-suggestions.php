<?php
/**
 * What a "frequently bought together" box suggests next to a product, and what the cart accepts.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Cart;

defined( 'ABSPATH' ) || exit;

/**
 * The shown list is short (the top `max` offers). The accepted pool is wider, so a box
 * that was valid when it was added does not drop when the catalog shifts a little.
 */
final class Fbt_Suggestions {
	/** Most products of the same category looked at when cross-sells and upsells are not enough. */
	const CATEGORY_LIMIT = 24;

	/**
	 * Whether a product page can show the box: the product is one of the campaign's pages, a simple
	 * product, and can be bought now.
	 *
	 * @param array $config    Campaign config.
	 * @param int   $anchor_id Product id of the page.
	 * @return bool
	 */
	public static function is_valid_anchor( array $config, $anchor_id ) {
		$anchor_id = (int) $anchor_id;
		if ( $anchor_id < 1 || ! in_array( $anchor_id, array_map( 'intval', $config['fbt']['anchors'] ), true ) ) {
			return false;
		}
		return self::is_usable_anchor( $anchor_id );
	}

	/**
	 * Whether a product can be the page's item: a simple product that is on sale and in stock.
	 *
	 * @param int $anchor_id Product id.
	 * @return bool
	 */
	public static function is_usable_anchor( $anchor_id ) {
		$product = wc_get_product( (int) $anchor_id );
		if ( ! $product instanceof \WC_Product ) {
			return false;
		}
		$row = array(
			'product_id'   => (int) $product->get_id(),
			'variation_id' => 0,
		);
		return Box_Resolver::is_offerable( $product, $row ) && $product->is_in_stock();
	}

	/**
	 * The offers to show next to a product: ordered, at most `max`, each one on sale and in stock.
	 *
	 * Manual: the campaign's list, in its order. Auto: cross-sells, then upsells, then products of the
	 * same category (simple products only).
	 *
	 * @param array $config    Campaign config.
	 * @param int   $anchor_id Product id of the page.
	 * @return int[] Product or variation ids.
	 */
	public static function suggestions( array $config, $anchor_id ) {
		$anchor_id = (int) $anchor_id;
		$max       = max( 1, (int) $config['fbt']['max'] );
		$manual    = 'manual' === $config['fbt']['source'];
		$found     = array();

		$take = static function ( array $ids ) use ( &$found, $anchor_id, $max, $manual ) {
			foreach ( $ids as $id ) {
				$id = (int) $id;
				if ( count( $found ) >= $max ) {
					return;
				}
				if ( $id !== $anchor_id && ! in_array( $id, $found, true ) && self::is_suggestable( $id, ! $manual ) ) {
					$found[] = $id;
				}
			}
		};

		if ( $manual ) {
			$take( $config['fbt']['ids'] );
			return $found;
		}

		$anchor = wc_get_product( $anchor_id );
		if ( ! $anchor instanceof \WC_Product ) {
			return array();
		}
		$take( $anchor->get_cross_sell_ids() );
		$take( $anchor->get_upsell_ids() );
		if ( count( $found ) < $max ) {
			$take( self::category_ids( $anchor_id ) );
		}
		return $found;
	}

	/**
	 * Whether the cart accepts a product next to the page's item: the campaign's list, or in auto mode
	 * any cross-sell, upsell or simple product of a category the page's product is in. This is wider
	 * than suggestions(), which only lists the top few.
	 *
	 * @param array $config    Campaign config.
	 * @param int   $anchor_id Product id of the page.
	 * @param int   $id        Product or variation id being added.
	 * @return bool
	 */
	public static function pool_contains( array $config, $anchor_id, $id ) {
		$anchor_id = (int) $anchor_id;
		$id        = (int) $id;
		if ( $id < 1 || $id === $anchor_id ) {
			return false;
		}
		if ( 'manual' === $config['fbt']['source'] ) {
			return in_array( $id, array_map( 'intval', $config['fbt']['ids'] ), true );
		}

		$anchor = wc_get_product( $anchor_id );
		if ( ! $anchor instanceof \WC_Product ) {
			return false;
		}
		if ( in_array( $id, array_map( 'intval', $anchor->get_cross_sell_ids() ), true ) || in_array( $id, array_map( 'intval', $anchor->get_upsell_ids() ), true ) ) {
			return true;
		}
		$product = wc_get_product( $id );
		if ( ! $product instanceof \WC_Product || ! $product->is_type( 'simple' ) ) {
			return false;
		}
		return (bool) array_intersect(
			array_map( 'intval', wc_get_product_term_ids( $anchor_id, 'product_cat' ) ),
			array_map( 'intval', wc_get_product_term_ids( $id, 'product_cat' ) )
		);
	}

	/**
	 * Published simple products in the page product's categories, newest first.
	 *
	 * @param int $anchor_id Product id of the page.
	 * @return int[]
	 */
	private static function category_ids( $anchor_id ) {
		$slugs = array();
		foreach ( wc_get_product_term_ids( $anchor_id, 'product_cat' ) as $term_id ) {
			$term = get_term( (int) $term_id, 'product_cat' );
			if ( $term instanceof \WP_Term ) {
				$slugs[] = $term->slug;
			}
		}
		if ( empty( $slugs ) ) {
			return array();
		}
		return array_map(
			'intval',
			wc_get_products(
				array(
					'status'       => 'publish',
					'type'         => array( 'simple' ),
					'category'     => $slugs,
					'exclude'      => array( $anchor_id ), // phpcs:ignore WordPressVIPMinimum.Performance.WPQueryParams.PostNotIn_exclude -- One id, the page's own product.
					'stock_status' => 'instock',
					'limit'        => self::CATEGORY_LIMIT,
					'orderby'      => 'date',
					'order'        => 'DESC',
					'return'       => 'ids',
				)
			)
		);
	}

	/**
	 * Whether a product can be offered next to the page's item: on sale, in stock, not hidden and
	 * not a box's container. Auto mode offers simple products only.
	 *
	 * @param int  $id          Product or variation id.
	 * @param bool $simple_only Only simple products.
	 * @return bool
	 */
	private static function is_suggestable( $id, $simple_only ) {
		$product = wc_get_product( $id );
		if ( ! $product instanceof \WC_Product ) {
			return false;
		}
		$is_variation = $product->is_type( 'variation' );
		if ( $simple_only && ! $product->is_type( 'simple' ) ) {
			return false;
		}
		$row = array(
			'product_id'   => $is_variation ? (int) $product->get_parent_id() : (int) $product->get_id(),
			'variation_id' => $is_variation ? (int) $product->get_id() : 0,
		);
		if ( ! Box_Resolver::is_offerable( $product, $row ) || ! $product->is_in_stock() ) {
			return false;
		}
		$source = $is_variation ? wc_get_product( $product->get_parent_id() ) : $product;
		return $source instanceof \WC_Product && 'hidden' !== $source->get_catalog_visibility();
	}
}
