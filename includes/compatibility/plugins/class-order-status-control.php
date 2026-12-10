<?php
/**
 * WooCommerce Order Status Control (SkyVerge) compatibility.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility\Plugins;

use MixMax\BoxBuilder\Cart\Box_Rules;
use MixMax\BoxBuilder\Cart\Order_Boxes;
use MixMax\BoxBuilder\Compatibility\Integration;

defined( 'ABSPATH' ) || exit;

/**
 * Its "Virtual Orders" setting completes a paid order when every product on it is virtual. It reads
 * the product of each order line, and a box line's product is the container, which is never virtual.
 * So an order with a box of downloads or services stayed on "Processing". When only boxes held the
 * order back, the boxes are judged by what is in them.
 */
final class Order_Status_Control extends Integration {
	/** The plugin's setting: none, all, virtual or virtual_downloadable. */
	const OPTION = 'wc_order_status_control_auto_complete_orders';

	/**
	 * Whether Order Status Control is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return class_exists( 'WC_Order_Status_Control' ) || class_exists( 'WC_Order_Status_Control_Loader' );
	}

	/** Add the hook, after the plugin's own (priority -1). */
	public function register() {
		add_filter( 'woocommerce_payment_complete_order_status', array( $this, 'complete_virtual_boxes' ), 0, 2 );
	}

	/**
	 * Complete a paid order whose boxes hold only virtual products, like any other virtual order.
	 *
	 * @param string $status   Status the order is about to get.
	 * @param int    $order_id Order ID.
	 * @return string
	 */
	public function complete_virtual_boxes( $status, $order_id ) {
		if ( 'processing' !== $status || 'virtual' !== get_option( self::OPTION ) ) {
			return $status;
		}
		$order = wc_get_order( $order_id );
		// The same statuses the plugin acts on.
		if ( ! $order instanceof \WC_Order || ! in_array( $order->get_status(), array( 'on-hold', 'pending', 'failed' ), true ) ) {
			return $status;
		}
		$has_box = false;
		foreach ( $order->get_items() as $item ) {
			if ( ! $item instanceof \WC_Order_Item_Product ) {
				return $status;
			}
			$json = $item->get_meta( Order_Boxes::META_BOX );
			$box  = is_string( $json ) && '' !== $json ? json_decode( $json, true ) : null;
			if ( is_array( $box ) ) {
				$has_box = true;
				$virtual = self::is_virtual_box( $box );
			} else {
				$product = $item->get_product();
				$virtual = $product instanceof \WC_Product && $product->is_virtual();
			}
			if ( ! $virtual ) {
				return $status;
			}
		}
		return $has_box ? 'completed' : $status;
	}

	/**
	 * Whether a box needs no shipping: only virtual items and free gift, and no gift wrap.
	 *
	 * @param array $box Box data saved on the order line.
	 * @return bool
	 */
	private static function is_virtual_box( array $box ) {
		if ( ! empty( $box['gift']['enabled'] ) || empty( $box['items'] ) || ! is_array( $box['items'] ) ) {
			return false;
		}
		$rows = $box['items'];
		if ( ! empty( $box['free_gift']['product_id'] ) ) {
			$rows[] = $box['free_gift'];
		}
		foreach ( $rows as $row ) {
			$id      = empty( $row['product_id'] ) ? 0 : Box_Rules::key( (int) $row['product_id'], isset( $row['variation_id'] ) ? (int) $row['variation_id'] : 0 );
			$product = $id ? wc_get_product( $id ) : null;
			if ( ! $product instanceof \WC_Product || ! $product->is_virtual() ) {
				return false;
			}
		}
		return true;
	}
}
