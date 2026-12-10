<?php
/**
 * FOX – Currency Switcher Professional for WooCommerce (WOOCS) compatibility.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility\Plugins;

use MixMax\BoxBuilder\Compatibility\Box_Lines;
use MixMax\BoxBuilder\Compatibility\Integration;

defined( 'ABSPATH' ) || exit;

/**
 * WOOCS has two modes.
 *
 * - "Multiple allowed" (pay in the selected currency): it converts every product price on read,
 *   at priority 9999. A box line is priced from prices it already converted, so without this the
 *   box total is converted twice. Its `woocs_skip_conversion` filter (1.5.5+) leaves our lines alone.
 * - Otherwise products stay in the store currency and WOOCS only converts what it displays, so
 *   the box needs nothing: campaign amounts stay in the store currency too.
 */
final class Woocs extends Integration {
	/**
	 * Whether WOOCS is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return null !== self::woocs();
	}

	/** Add the hooks. */
	public function register() {
		add_filter( 'woocs_skip_conversion', array( $this, 'skip_conversion' ), 10, 3 );
		add_filter( 'mmbb_convert_amount', array( $this, 'convert_amount' ), 10, 2 );
		add_filter( 'mmbb_products_cache_context', array( $this, 'cache_context' ) );
		add_action( 'woocommerce_before_calculate_totals', array( Box_Lines::class, 'mark_priced' ), 30 );
	}

	/**
	 * The WOOCS instance.
	 *
	 * @return object|null
	 */
	private static function woocs() {
		global $WOOCS; // phpcs:ignore WordPress.NamingConventions.ValidVariableName.VariableNotSnakeCase -- WOOCS's own global.
		return is_object( $WOOCS ) && isset( $WOOCS->current_currency ) ? $WOOCS : null; // phpcs:ignore WordPress.NamingConventions.ValidVariableName.VariableNotSnakeCase
	}

	/**
	 * Whether WOOCS converts product prices in this request (multiple mode, another currency).
	 *
	 * @return bool
	 */
	private function converting() {
		$woocs = self::woocs();
		if ( null === $woocs || empty( $woocs->is_multiple_allowed ) || ( is_admin() && ! wp_doing_ajax() ) ) {
			return false;
		}
		return $woocs->current_currency !== $woocs->default_currency;
	}

	/**
	 * Leave a price this plugin set alone.
	 *
	 * @param bool        $skip    Whether to skip.
	 * @param mixed       $price   Price.
	 * @param \WC_Product $product Product.
	 * @return bool
	 */
	public function skip_conversion( $skip, $price, $product = null ) {
		unset( $price );
		return $skip || Box_Lines::owns_price( $product );
	}

	/**
	 * Convert a store-currency campaign amount the way WOOCS converts product prices.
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
		$woocs = self::woocs();
		// Read the rate directly: woocs_exchange_value() formats with the store's decimal
		// separator, which a cast to float would cut at a comma.
		try {
			$currencies = method_exists( $woocs, 'get_currencies' ) ? $woocs->get_currencies() : array();
		} catch ( \Throwable $error ) {
			return $amount;
		}
		if ( empty( $currencies[ $woocs->current_currency ]['rate'] ) ) {
			return $amount;
		}
		return (float) $amount * (float) $currencies[ $woocs->current_currency ]['rate'];
	}

	/**
	 * Keep cached product lists apart per currency.
	 *
	 * @param string $context Cache context from other integrations.
	 * @return string
	 */
	public function cache_context( $context ) {
		return $this->converting() ? $context . '|currency:' . self::woocs()->current_currency : $context;
	}
}
