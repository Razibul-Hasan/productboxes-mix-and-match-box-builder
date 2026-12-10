<?php
/**
 * WooCommerce ShipStation Integration (woocommerce-shipstation-integration) compatibility.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility\Plugins;

use MixMax\BoxBuilder\Cart\Container_Products;
use MixMax\BoxBuilder\Compatibility\Integration;

defined( 'ABSPATH' ) || exit;

/**
 * ShipStation exports a box as one line and reads its weight from the line's product. The box's
 * real weight (its items added up) and "needs no shipping" flag only lived on the cart copy of the
 * container product, so ShipStation got a weightless box, and a box of downloads still looked
 * shippable. Both are saved on the order line at checkout (hidden), and the order line's product
 * carries them again whenever another plugin reads it.
 */
final class Shipstation extends Integration {
	/** Hidden order item meta. */
	const WEIGHT  = '_mmbb_weight';
	const VIRTUAL = '_mmbb_virtual';

	/**
	 * Whether the ShipStation integration is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return defined( 'WC_SHIPSTATION_VERSION' );
	}

	/** Add the hooks. */
	public function register() {
		add_action( 'woocommerce_checkout_create_order_line_item', array( $this, 'save_shipping_data' ), 20, 3 );
		add_filter( 'woocommerce_order_item_product', array( $this, 'item_product' ), 20, 2 );
		add_filter( 'woocommerce_hidden_order_itemmeta', array( $this, 'hide_meta' ) );
	}

	/**
	 * Save the box's weight and shipping flag on its order line.
	 *
	 * @param \WC_Order_Item_Product $item   Order line.
	 * @param string                 $key    Cart item key.
	 * @param array                  $values Cart item.
	 */
	public function save_shipping_data( $item, $key, $values ) {
		unset( $key );
		if ( ! isset( $values['mmbb_box'], $values['data'] ) || ! $values['data'] instanceof \WC_Product || ! $item instanceof \WC_Order_Item_Product ) {
			return;
		}
		$item->add_meta_data( self::WEIGHT, (string) $values['data']->get_weight(), true );
		$item->add_meta_data( self::VIRTUAL, $values['data']->is_virtual() ? 'yes' : 'no', true );
	}

	/**
	 * Give the order line's container product the box's saved weight and shipping flag.
	 *
	 * @param \WC_Product|false $product Product.
	 * @param \WC_Order_Item    $item    Order line.
	 * @return \WC_Product|false
	 */
	public function item_product( $product, $item ) {
		if ( ! $product instanceof \WC_Product || ! $item instanceof \WC_Order_Item_Product || ! Container_Products::is_container( $product ) ) {
			return $product;
		}
		$weight  = $item->get_meta( self::WEIGHT );
		$virtual = $item->get_meta( self::VIRTUAL );
		if ( '' === (string) $weight && '' === (string) $virtual ) {
			return $product;
		}
		// A copy, so the stored container product is never changed or saved.
		$copy = clone $product;
		if ( '' !== (string) $weight ) {
			$copy->set_weight( $weight );
		}
		if ( '' !== (string) $virtual ) {
			$copy->set_virtual( 'yes' === $virtual );
		}
		return $copy;
	}

	/**
	 * Keep the saved shipping data out of order screens and emails.
	 *
	 * @param string[] $keys Hidden meta keys.
	 * @return string[]
	 */
	public function hide_meta( $keys ) {
		$keys   = is_array( $keys ) ? $keys : array();
		$keys[] = self::WEIGHT;
		$keys[] = self::VIRTUAL;
		return $keys;
	}
}
