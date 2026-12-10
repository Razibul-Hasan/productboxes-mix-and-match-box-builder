<?php
/**
 * Advanced Dynamic Pricing for WooCommerce (AlgolPlus) compatibility.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility\Plugins;

use MixMax\BoxBuilder\Compatibility\Box_Lines;
use MixMax\BoxBuilder\Compatibility\Integration;

defined( 'ABSPATH' ) || exit;

/**
 * Advanced Dynamic Pricing re-processes the whole cart after every other plugin has priced it,
 * on `woocommerce_after_calculate_totals` at PHP_INT_MAX, so its rules discounted a box that
 * already carries its own discount, and no later price fix could win.
 *
 * Its own opt-out is an "immutable" attribute in the line's `adp` data: rule processors skip
 * such lines. Box lines get it when they are added and when the cart loads from the session.
 */
final class Advanced_Dynamic_Pricing extends Integration {
	/** ADP's cart item data key and its attributes key. */
	const KEY       = 'adp';
	const ATTR      = 'attr';
	const IMMUTABLE = 'immutable';

	/**
	 * Whether Advanced Dynamic Pricing is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return defined( 'WC_ADP_VERSION' ) || class_exists( '\ADP\BaseVersion\Includes\WC\WcCartItemFacade' );
	}

	/** Add the hooks. */
	public function register() {
		add_filter( 'woocommerce_add_cart_item_data', array( $this, 'mark' ), 99 );
		add_filter( 'woocommerce_get_cart_item_from_session', array( $this, 'mark' ), 99 );
	}

	/**
	 * Mark a box line immutable for ADP.
	 *
	 * @param array $data Cart item data.
	 * @return array
	 */
	public function mark( $data ) {
		if ( ! Box_Lines::is_box_line( $data ) ) {
			return $data;
		}
		if ( ! isset( $data[ self::KEY ] ) || ! is_array( $data[ self::KEY ] ) ) {
			$data[ self::KEY ] = array();
		}
		$attributes = isset( $data[ self::KEY ][ self::ATTR ] ) && is_array( $data[ self::KEY ][ self::ATTR ] ) ? $data[ self::KEY ][ self::ATTR ] : array();
		if ( ! in_array( self::IMMUTABLE, $attributes, true ) ) {
			$attributes[] = self::IMMUTABLE;
		}
		$data[ self::KEY ][ self::ATTR ] = $attributes;
		return $data;
	}
}
