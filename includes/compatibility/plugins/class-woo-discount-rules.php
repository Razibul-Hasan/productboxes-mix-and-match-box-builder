<?php
/**
 * Discount Rules for WooCommerce (Flycart, woo-discount-rules) compatibility.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility\Plugins;

use MixMax\BoxBuilder\Compatibility\Box_Lines;
use MixMax\BoxBuilder\Compatibility\Integration;

defined( 'ABSPATH' ) || exit;

/**
 * Discount Rules re-prices cart lines at `woocommerce_before_calculate_totals` priority 1000,
 * after this plugin. It reads the price this plugin set and discounts it again, so a store-wide
 * "10% off everything" rule discounted a box that already carries its own discount.
 *
 * Box lines are left out of its product rules and its quantity counts, the way it treats
 * Composite Products. Cart-level rules (a fee or a discount on the cart subtotal) still apply,
 * because that is the merchant's own cart policy.
 */
final class Woo_Discount_Rules extends Integration {
	/**
	 * Whether Discount Rules (v2) is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return defined( 'WDR_VERSION' ) || class_exists( '\Wdr\App\Router' );
	}

	/** Add the hooks. */
	public function register() {
		add_filter( 'advanced_woo_discount_rules_calculate_discount_for_cart_item', array( $this, 'skip_box_line' ), 20, 2 );
		add_filter( 'advanced_woo_discount_rules_include_cart_item_to_count_quantity', array( $this, 'skip_box_line' ), 20, 2 );
	}

	/**
	 * Leave box lines out.
	 *
	 * @param bool  $apply     Whether the rule applies to or counts this line.
	 * @param array $cart_item Cart item.
	 * @return bool
	 */
	public function skip_box_line( $apply, $cart_item ) {
		return Box_Lines::is_box_line( $cart_item ) ? false : $apply;
	}
}
