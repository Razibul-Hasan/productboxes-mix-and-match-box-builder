<?php
/**
 * FunnelKit Cart / Cart for WooCommerce (cart-for-woocommerce) compatibility.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility\Plugins;

use MixMax\BoxBuilder\Compatibility\Box_Lines;
use MixMax\BoxBuilder\Compatibility\Integration;

defined( 'ABSPATH' ) || exit;

/**
 * FunnelKit's slide-in cart follows the cart's quantity and remove-link filters, but treats only
 * its own bundle children as child lines. A box's item lines are marked as children too, so they
 * get no delete icon, quantity box or "you saved" text, and its update request refuses to change
 * the quantity of a locked line (the cart form's own validation filter, which it applies).
 */
final class Funnelkit_Cart extends Integration {
	/**
	 * Whether FunnelKit Cart is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return defined( 'FKCART_VERSION' );
	}

	/** Add the hooks. */
	public function register() {
		add_filter( 'fkcart_is_child_item', array( $this, 'is_child' ), 20, 2 );
		add_filter( 'woocommerce_update_cart_validation', array( $this, 'keep_quantity' ), 20, 4 );
	}

	/**
	 * A box's item lines are child lines.
	 *
	 * @param bool  $is_child  Whether the line is a child.
	 * @param array $cart_item Cart item.
	 * @return bool
	 */
	public function is_child( $is_child, $cart_item ) {
		return $is_child || Box_Lines::is_child( $cart_item );
	}

	/**
	 * Refuse a new quantity on a locked line.
	 *
	 * @param bool   $passed    Whether the update passed.
	 * @param string $key       Cart item key.
	 * @param array  $cart_item Cart item.
	 * @param float  $quantity  New quantity.
	 * @return bool
	 */
	public function keep_quantity( $passed, $key, $cart_item, $quantity ) {
		unset( $key );
		if ( ! $passed || ! Box_Lines::is_locked( $cart_item ) ) {
			return $passed;
		}
		return isset( $cart_item['quantity'] ) && (float) $cart_item['quantity'] === (float) $quantity;
	}
}
