<?php
/**
 * Min and Max Quantity for WooCommerce (BeRocket, minmax-quantity-for-woocommerce) compatibility.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility\Plugins;

use MixMax\BoxBuilder\Compatibility\Box_Lines;
use MixMax\BoxBuilder\Compatibility\Integration;

defined( 'ABSPATH' ) || exit;

/**
 * BeRocket's Min/Max checks every cart line after totals and in the Store API. A box container
 * (quantity 1) and the item lines of a box (one each) broke "at least N of this product" rules,
 * and the error notices blocked checkout. A box already enforces its own item rules, so its
 * lines are left out of BeRocket's per-line checks, and the Cart block keeps the quantity
 * limits this plugin sets for them.
 */
final class Minmax_Quantity extends Integration {
	/**
	 * Whether BeRocket Min/Max Quantity is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return class_exists( 'BeRocket_MM_Quantity' );
	}

	/** Add the hooks. */
	public function register() {
		add_filter( 'berocket_minmax_limitation_not_check_for_product', array( $this, 'skip_box_line' ), 20, 2 );
		add_filter( 'woocommerce_store_api_product_quantity_minimum', array( $this, 'minimum' ), 501, 3 );
		add_filter( 'woocommerce_store_api_product_quantity_maximum', array( $this, 'maximum' ), 501, 3 );
		add_filter( 'woocommerce_store_api_product_quantity_multiple_of', array( $this, 'multiple_of' ), 501, 3 );
	}

	/**
	 * Skip box lines in BeRocket's cart check.
	 *
	 * @param bool  $skip  Whether to skip the line.
	 * @param array $line  Cart item.
	 * @return bool
	 */
	public function skip_box_line( $skip, $line ) {
		return $skip || Box_Lines::is_box_line( $line );
	}

	/**
	 * Smallest quantity of a box line.
	 *
	 * @param mixed       $value     Value.
	 * @param \WC_Product $product   Product.
	 * @param array|null  $cart_item Cart item.
	 * @return mixed
	 */
	public function minimum( $value, $product, $cart_item = null ) {
		unset( $product );
		return Box_Lines::is_box_line( $cart_item ) ? 1 : $value;
	}

	/**
	 * Largest quantity of a box line: never below the quantity it already has.
	 *
	 * @param mixed       $value     Value.
	 * @param \WC_Product $product   Product.
	 * @param array|null  $cart_item Cart item.
	 * @return mixed
	 */
	public function maximum( $value, $product, $cart_item = null ) {
		unset( $product );
		if ( ! Box_Lines::is_box_line( $cart_item ) ) {
			return $value;
		}
		$quantity = isset( $cart_item['quantity'] ) ? (int) $cart_item['quantity'] : 1;
		return Box_Lines::is_locked( $cart_item ) ? $quantity : max( (int) $value, $quantity );
	}

	/**
	 * Step of a box line.
	 *
	 * @param mixed       $value     Value.
	 * @param \WC_Product $product   Product.
	 * @param array|null  $cart_item Cart item.
	 * @return mixed
	 */
	public function multiple_of( $value, $product, $cart_item = null ) {
		unset( $product );
		return Box_Lines::is_box_line( $cart_item ) ? 1 : $value;
	}
}
