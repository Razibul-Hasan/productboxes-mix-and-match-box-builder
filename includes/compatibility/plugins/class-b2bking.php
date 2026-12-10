<?php
/**
 * B2BKing (b2bking-wholesale-for-woocommerce and B2BKing Pro) compatibility.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility\Plugins;

use MixMax\BoxBuilder\Cart\Container_Products;
use MixMax\BoxBuilder\Compatibility\Box_Lines;
use MixMax\BoxBuilder\Compatibility\Integration;

defined( 'ABSPATH' ) || exit;

/**
 * B2BKing applies group prices (priority 999) and dynamic rules (priority 9999) in
 * `woocommerce_before_calculate_totals`, after this plugin, with `set_price( get_sale_price() )`.
 * For B2B customers that replaced the box total, or an item's share of it, with a catalogue price.
 *
 * - The container is treated like B2BKing's own offer products, which its rules skip.
 * - The price this plugin set is kept: noted at priority 30, set again last, and returned by the
 *   price getter after B2BKing's group-price filter. B2BKing has no per-line opt-out.
 */
final class B2bking extends Integration {
	/** In-memory product meta holding the price this plugin set. Never saved. */
	const LOCKED = '_mmbb_locked_price';

	/**
	 * Whether B2BKing is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return defined( 'B2BKINGCORE_DIR' ) || defined( 'B2BKING_DIR' ) || class_exists( 'B2bkingcore' ) || class_exists( 'B2bking' );
	}

	/** Add the hooks. */
	public function register() {
		add_filter( 'b2bking_get_offer_product_id', array( $this, 'container_as_offer' ), 10, 2 );
		add_action( 'woocommerce_before_calculate_totals', array( $this, 'note_prices' ), 30 );
		add_action( 'woocommerce_before_calculate_totals', array( $this, 'restore_prices' ), PHP_INT_MAX );
		add_filter( 'woocommerce_product_get_price', array( $this, 'locked_price' ), PHP_INT_MAX, 2 );
		add_filter( 'woocommerce_product_variation_get_price', array( $this, 'locked_price' ), PHP_INT_MAX, 2 );
	}

	/**
	 * B2BKing skips its offer product in every rule; a box container is skipped the same way.
	 *
	 * @param int|string $offer_id   B2BKing offer product id.
	 * @param int        $product_id Product being priced.
	 * @return int|string
	 */
	public function container_as_offer( $offer_id, $product_id ) {
		$product = $product_id ? wc_get_product( $product_id ) : null;
		return $product && Container_Products::is_container( $product ) ? $product_id : $offer_id;
	}

	/**
	 * Note the price this plugin set on each box line.
	 *
	 * @param \WC_Cart $cart Cart.
	 */
	public function note_prices( $cart ) {
		if ( ! $cart instanceof \WC_Cart ) {
			return;
		}
		foreach ( $cart->get_cart() as $line ) {
			if ( Box_Lines::is_box_line( $line ) && isset( $line['data'] ) && $line['data'] instanceof \WC_Product ) {
				$line['data']->update_meta_data( self::LOCKED, (string) $line['data']->get_price( 'edit' ) );
			}
		}
	}

	/**
	 * Set the noted price again after B2BKing's rules.
	 *
	 * @param \WC_Cart $cart Cart.
	 */
	public function restore_prices( $cart ) {
		if ( ! $cart instanceof \WC_Cart ) {
			return;
		}
		foreach ( $cart->get_cart() as $line ) {
			if ( ! Box_Lines::is_box_line( $line ) || ! isset( $line['data'] ) || ! $line['data'] instanceof \WC_Product ) {
				continue;
			}
			$locked = $line['data']->get_meta( self::LOCKED );
			if ( '' !== (string) $locked ) {
				$line['data']->set_price( $locked );
			}
		}
	}

	/**
	 * Return the noted price over B2BKing's group-price filter.
	 *
	 * @param mixed       $price   Price.
	 * @param \WC_Product $product Product.
	 * @return mixed
	 */
	public function locked_price( $price, $product ) {
		if ( ! $product instanceof \WC_Product ) {
			return $price;
		}
		$locked = $product->get_meta( self::LOCKED );
		return '' !== (string) $locked ? $locked : $price;
	}
}
