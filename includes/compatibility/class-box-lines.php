<?php
/**
 * Shared checks on box cart lines, for integrations.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility;

use MixMax\BoxBuilder\Cart\Container_Products;

defined( 'ABSPATH' ) || exit;

/**
 * What integrations need to know about the cart lines this plugin adds.
 *
 * A box is a container line carrying `mmbb_box`. In items mode each item is its own line
 * carrying `mmbb_parent`. Both are priced by this plugin in `woocommerce_before_calculate_totals`.
 */
final class Box_Lines {
	/**
	 * In-memory product meta that marks a price this plugin has already set. Never saved.
	 * The same key the WooPayments integration uses, so every currency integration agrees.
	 */
	const PRICED = '_mmbb_price_final';

	/**
	 * Whether a cart line is a box or an item of one.
	 *
	 * @param mixed $cart_item Cart item.
	 * @return bool
	 */
	public static function is_box_line( $cart_item ) {
		return is_array( $cart_item ) && ( isset( $cart_item['mmbb_box'] ) || isset( $cart_item['mmbb_parent'] ) );
	}

	/**
	 * Whether a cart line is an item inside a box (items mode).
	 *
	 * @param mixed $cart_item Cart item.
	 * @return bool
	 */
	public static function is_child( $cart_item ) {
		return is_array( $cart_item ) && ! empty( $cart_item['mmbb_parent'] );
	}

	/**
	 * Whether a line's quantity is fixed: every item line, and an items-mode header.
	 * Mirrors the rule the cart and the Cart block already follow.
	 *
	 * @param mixed $cart_item Cart item.
	 * @return bool
	 */
	public static function is_locked( $cart_item ) {
		return self::is_child( $cart_item ) || ( is_array( $cart_item ) && isset( $cart_item['mmbb_box']['mode'] ) && 'items' === $cart_item['mmbb_box']['mode'] );
	}

	/**
	 * A cart line by key from the current cart.
	 *
	 * @param string $key Cart item key.
	 * @return array Empty when there is no cart or no such line.
	 */
	public static function line( $key ) {
		if ( ! function_exists( 'WC' ) || ! WC()->cart instanceof \WC_Cart ) {
			return array();
		}
		$line = WC()->cart->get_cart_item( (string) $key );
		return is_array( $line ) ? $line : array();
	}

	/**
	 * Whether the current cart holds a box.
	 *
	 * @return bool
	 */
	public static function cart_has_box() {
		if ( ! function_exists( 'WC' ) || ! WC()->cart instanceof \WC_Cart ) {
			return false;
		}
		foreach ( WC()->cart->get_cart() as $line ) {
			if ( self::is_box_line( $line ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Whether this plugin owns a product's price: a container, or a box line already priced.
	 *
	 * @param mixed $product Product.
	 * @return bool
	 */
	public static function owns_price( $product ) {
		return $product instanceof \WC_Product && ( Container_Products::is_container( $product ) || 'yes' === $product->get_meta( self::PRICED ) );
	}

	/**
	 * Mark every box line once this plugin has priced it, so a currency plugin leaves it alone.
	 *
	 * Call at `woocommerce_before_calculate_totals` after priority 20. Item lines keep their
	 * regular and sale price in the shopper's currency: the values read here are still
	 * converted, because the product is not marked yet. Changes are in memory only.
	 *
	 * @param \WC_Cart $cart Cart.
	 */
	public static function mark_priced( $cart ) {
		if ( ! $cart instanceof \WC_Cart ) {
			return;
		}
		foreach ( $cart->get_cart() as $line ) {
			if ( ! self::is_box_line( $line ) || ! isset( $line['data'] ) || ! $line['data'] instanceof \WC_Product ) {
				continue;
			}
			$product = $line['data'];
			if ( isset( $line['mmbb_parent'] ) && 'yes' !== $product->get_meta( self::PRICED ) ) {
				$regular = $product->get_regular_price();
				$sale    = $product->get_sale_price();
				if ( '' !== (string) $regular ) {
					$product->set_regular_price( $regular );
				}
				if ( '' !== (string) $sale ) {
					$product->set_sale_price( $sale );
				}
			}
			$product->update_meta_data( self::PRICED, 'yes' );
		}
	}
}
