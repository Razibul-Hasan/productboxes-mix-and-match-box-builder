<?php
/**
 * Smart Coupons for WooCommerce (WebToffee, wt-smart-coupons-for-woocommerce) compatibility.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility\Plugins;

use MixMax\BoxBuilder\Cart\Cart_Lines;
use MixMax\BoxBuilder\Compatibility\Integration;

defined( 'ABSPATH' ) || exit;

/**
 * WebToffee's BOGO module answers `woocommerce_coupon_is_valid_for_product` with true for every
 * BOGO coupon, at the same priority as this plugin and later, so it overrode a box's "coupons
 * not allowed" setting. The box's own answer is given again after it.
 */
final class Smart_Coupons extends Integration {
	/**
	 * Whether WebToffee Smart Coupons is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return defined( 'WEBTOFFEE_SMARTCOUPON_VERSION' ) || class_exists( 'Wt_Smart_Coupon' );
	}

	/** Add the hooks. */
	public function register() {
		add_filter( 'woocommerce_coupon_is_valid_for_product', array( $this, 'box_rule' ), 99, 4 );
	}

	/**
	 * Keep coupons off a box whose campaign does not allow them.
	 *
	 * @param bool        $valid   Whether the coupon applies.
	 * @param \WC_Product $product Product.
	 * @param \WC_Coupon  $coupon  Coupon.
	 * @param array|null  $values  Cart item.
	 * @return bool
	 */
	public function box_rule( $valid, $product, $coupon, $values = null ) {
		unset( $product, $coupon );
		if ( ! $valid || ! is_array( $values ) ) {
			return $valid;
		}
		return false === Cart_Lines::coupons_allowed( $values ) ? false : $valid;
	}
}
