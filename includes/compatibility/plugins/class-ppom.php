<?php
/**
 * PPOM – Product Addons & Custom Fields for WooCommerce (woocommerce-product-addon) compatibility.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility\Plugins;

use MixMax\BoxBuilder\Compatibility\Integration;

defined( 'ABSPATH' ) || exit;

/**
 * PPOM checks its required fields again in `woocommerce_add_cart_item_data` for any add to cart
 * it did not validate itself. A box is added by this plugin's own request, so a PPOM field group
 * set for all products (or a category the box items are in) made every box add fail with
 * "field is required". The box has no PPOM fields to fill, so PPOM sees none while a box is added.
 */
final class Ppom extends Integration {
	/**
	 * Whether PPOM is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return defined( 'PPOM_PATH' ) || class_exists( 'PPOM_Meta' );
	}

	/** Add the hooks. */
	public function register() {
		add_filter( 'ppom_meta_fields', array( $this, 'no_fields_while_adding_box' ), 99 );
	}

	/**
	 * No PPOM fields while this plugin adds a box to the cart.
	 *
	 * @param mixed $fields PPOM fields.
	 * @return mixed
	 */
	public function no_fields_while_adding_box( $fields ) {
		return doing_action( 'wc_ajax_mmbb_add_box' ) ? array() : $fields;
	}
}
