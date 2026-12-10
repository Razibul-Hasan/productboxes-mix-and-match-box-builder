<?php
/**
 * CURCY – Multi Currency for WooCommerce (woo-multi-currency, free and premium) compatibility.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility\Plugins;

use MixMax\BoxBuilder\Compatibility\Box_Lines;
use MixMax\BoxBuilder\Compatibility\Integration;

defined( 'ABSPATH' ) || exit;

/**
 * CURCY converts every product price on read, at priority 99 on the price getters, with no
 * way to skip a product. A box line is priced by this plugin from prices CURCY has already
 * converted, so without this CURCY converts the box total a second time (price × rate × rate).
 *
 * - Box lines are marked once priced, and a later getter filter hands back the stored price.
 * - Amounts a merchant typed into a campaign (box price, fixed discount, fees) are converted
 *   with CURCY's own wmc_get_price(), which also keeps the store currency at checkout when
 *   CURCY's "pay in the selected currency" is off.
 * - Product lists are cached per currency.
 */
final class Curcy extends Integration {
	/** Price getters CURCY converts. */
	const GETTERS = array(
		'woocommerce_product_get_price'                   => 'price',
		'woocommerce_product_variation_get_price'         => 'price',
		'woocommerce_product_get_regular_price'           => 'regular_price',
		'woocommerce_product_variation_get_regular_price' => 'regular_price',
		'woocommerce_product_get_sale_price'              => 'sale_price',
		'woocommerce_product_variation_get_sale_price'    => 'sale_price',
	);

	/**
	 * Whether CURCY is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return null !== self::settings() && function_exists( 'wmc_get_price' );
	}

	/** Add the hooks. */
	public function register() {
		add_filter( 'mmbb_convert_amount', array( $this, 'convert_amount' ), 10, 2 );
		add_filter( 'mmbb_products_cache_context', array( $this, 'cache_context' ) );
		add_action( 'woocommerce_before_calculate_totals', array( Box_Lines::class, 'mark_priced' ), 30 );
		foreach ( array_keys( self::GETTERS ) as $hook ) {
			// After CURCY's 99, so the stored price is what the cart reads.
			add_filter( $hook, array( $this, 'keep_price' ), 100, 2 );
		}
	}

	/**
	 * CURCY's settings object, free or premium.
	 *
	 * @return object|null
	 */
	private static function settings() {
		foreach ( array( 'WOOMULTI_CURRENCY_Data', 'WOOMULTI_CURRENCY_F_Data' ) as $class ) {
			if ( class_exists( $class ) && method_exists( $class, 'get_ins' ) ) {
				return $class::get_ins();
			}
		}
		return null;
	}

	/**
	 * Whether CURCY is switched on and the shopper is not in the store currency.
	 *
	 * @return bool
	 */
	private function converting() {
		$settings = self::settings();
		if ( null === $settings || ( method_exists( $settings, 'get_enable' ) && ! $settings->get_enable() ) ) {
			return false;
		}
		if ( is_admin() && ! wp_doing_ajax() ) {
			return false;
		}
		return $settings->get_current_currency() && $settings->get_current_currency() !== $settings->get_default_currency();
	}

	/**
	 * Convert a store-currency campaign amount the way CURCY converts product prices.
	 *
	 * @param int|float|string $amount Amount in the store currency.
	 * @param string           $kind   price, discount or fee.
	 * @return int|float|string
	 */
	public function convert_amount( $amount, $kind ) {
		unset( $kind );
		if ( ! is_numeric( $amount ) || ! $this->converting() ) {
			return $amount;
		}
		try {
			return wmc_get_price( (float) $amount );
		} catch ( \Throwable $error ) {
			return $amount;
		}
	}

	/**
	 * Keep cached product lists apart per currency.
	 *
	 * @param string $context Cache context from other integrations.
	 * @return string
	 */
	public function cache_context( $context ) {
		$settings = self::settings();
		if ( null === $settings || ! $this->converting() ) {
			return $context;
		}
		return $context . '|currency:' . $settings->get_current_currency();
	}

	/**
	 * Hand back the price this plugin stored on a box line, undoing CURCY's second conversion.
	 *
	 * @param mixed       $price   Price after CURCY.
	 * @param \WC_Product $product Product.
	 * @return mixed
	 */
	public function keep_price( $price, $product ) {
		if ( ! Box_Lines::owns_price( $product ) ) {
			return $price;
		}
		$field  = self::GETTERS[ current_filter() ] ?? 'price';
		$method = 'get_' . $field;
		return $product->$method( 'edit' );
	}
}
