<?php
/**
 * Cart Abandonment Recovery for WooCommerce (CartFlows, woo-cart-abandonment-recovery) compatibility.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility\Plugins;

use MixMax\BoxBuilder\Compatibility\Integration;

defined( 'ABSPATH' ) || exit;

/**
 * When a shopper opens a recovery link, the plugin first adds each saved line again with
 * `add_to_cart()`, then puts the saved cart back as a whole. The first pass fails for a box
 * container (only this plugin adds one) and leaves "Sorry, this product cannot be purchased"
 * on the page, although the box comes back intact in the second pass. Those notices are
 * cleared and the cart is priced again once the cart is restored.
 */
final class Cart_Abandonment_Recovery extends Integration {
	/**
	 * Whether Cart Abandonment Recovery is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return defined( 'CARTFLOWS_CA_VER' );
	}

	/** Add the hooks. */
	public function register() {
		add_action( 'wcar_after_restore_cart_abandonment_data', array( $this, 'after_restore' ) );
	}

	/** Drop the failed-add notices and price the restored box. */
	public function after_restore() {
		if ( ! function_exists( 'WC' ) || ! WC()->cart instanceof \WC_Cart ) {
			return;
		}
		$restored = false;
		foreach ( WC()->cart->get_cart() as $line ) {
			if ( isset( $line['mmbb_box'] ) ) {
				$restored = true;
				break;
			}
		}
		if ( ! $restored ) {
			return;
		}
		if ( function_exists( 'wc_get_notices' ) && function_exists( 'wc_set_notices' ) ) {
			// Keep every notice except the errors the failed first pass left.
			$notices = wc_get_notices();
			unset( $notices['error'] );
			wc_set_notices( $notices );
		}
		WC()->cart->calculate_totals();
	}
}
