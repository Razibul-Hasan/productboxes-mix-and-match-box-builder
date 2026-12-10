<?php
/**
 * Wholesale Suite – WooCommerce Wholesale Prices (woocommerce-wholesale-prices) compatibility.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility\Plugins;

use MixMax\BoxBuilder\Compatibility\Box_Lines;
use MixMax\BoxBuilder\Compatibility\Integration;

defined( 'ABSPATH' ) || exit;

/**
 * Wholesale Prices sets wholesale prices at `woocommerce_before_calculate_totals` priority 10.
 * This plugin prices box lines after it, so the box total wins, but box item lines still got
 * flagged "wholesale priced" and showed a struck-through "Wholesale Price" next to a price that
 * is not the wholesale one. Box lines are left out of its per-product wholesale pricing.
 */
final class Wholesale_Prices extends Integration {
	/**
	 * Whether Wholesale Prices is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return class_exists( 'WooCommerceWholeSalePrices' );
	}

	/** Add the hooks. */
	public function register() {
		add_filter( 'wwp_apply_wholesale_price_per_product_level', array( $this, 'skip_box_line' ), 20, 2 );
	}

	/**
	 * Leave box lines out of wholesale pricing.
	 *
	 * @param bool  $apply     Whether to apply the wholesale price.
	 * @param array $cart_item Cart item.
	 * @return bool
	 */
	public function skip_box_line( $apply, $cart_item ) {
		return Box_Lines::is_box_line( $cart_item ) ? false : $apply;
	}
}
