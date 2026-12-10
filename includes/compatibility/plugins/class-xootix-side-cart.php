<?php
/**
 * Side Cart WooCommerce (XootiX, side-cart-woocommerce) compatibility.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility\Plugins;

use MixMax\BoxBuilder\Compatibility\Box_Lines;
use MixMax\BoxBuilder\Compatibility\Integration;

defined( 'ABSPATH' ) || exit;

/**
 * XootiX's side cart draws its own quantity box and delete icon and updates the cart through its
 * own request, so it skipped the filters that lock a box's item lines. A shopper could change
 * one item of a box or take it out alone, which emptied the whole box with a notice.
 *
 * Its quantity box and delete icon are hidden on lines whose quantity is fixed (item lines and
 * an items-mode header; a header can still be removed, which takes its items with it), and its
 * update request refuses the same changes.
 */
final class Xootix_Side_Cart extends Integration {
	/**
	 * Whether the XootiX side cart is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return defined( 'XOO_WSC_PLUGIN_FILE' );
	}

	/** Add the hooks. */
	public function register() {
		add_filter( 'xoo_wsc_product_args', array( $this, 'product_args' ), 20, 4 );
		add_filter( 'xoo_wsc_update_quantity', array( $this, 'allow_update' ), 20, 3 );
	}

	/**
	 * Hide the quantity box on locked lines and the delete icon on item lines.
	 *
	 * @param array       $args      Template arguments.
	 * @param \WC_Product $product   Product.
	 * @param array       $cart_item Cart item.
	 * @param string      $key       Cart item key.
	 * @return array
	 */
	public function product_args( $args, $product, $cart_item, $key ) {
		unset( $product, $key );
		if ( ! is_array( $args ) || ! Box_Lines::is_locked( $cart_item ) ) {
			return $args;
		}
		$args['updateQty'] = false;
		if ( Box_Lines::is_child( $cart_item ) ) {
			$args['showPdel'] = false;
		}
		return $args;
	}

	/**
	 * Refuse a quantity change on a locked line, and removing an item line alone.
	 *
	 * @param bool   $ok  Whether to update.
	 * @param string $key Cart item key.
	 * @param float  $qty New quantity; 0 removes.
	 * @return bool
	 */
	public function allow_update( $ok, $key, $qty ) {
		$line = Box_Lines::line( $key );
		if ( ! $ok || ! Box_Lines::is_locked( $line ) ) {
			return $ok;
		}
		if ( Box_Lines::is_child( $line ) ) {
			return false;
		}
		// An items-mode header: removing it is fine, changing its quantity is not.
		return 0.0 === (float) $qty;
	}
}
