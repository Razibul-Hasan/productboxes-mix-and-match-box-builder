<?php
/**
 * Shows a "frequently bought together" box on its product pages.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Storefront;

use MixMax\BoxBuilder\Campaigns\Campaign_Repository;
use MixMax\BoxBuilder\Campaigns\Fbt_Index;
use MixMax\BoxBuilder\Campaigns\Status;
use MixMax\BoxBuilder\Settings\Settings;

defined( 'ABSPATH' ) || exit;

/**
 * Prints the box next to the product's Add to cart form. The hooks fire in classic templates and in
 * the block theme's Add to cart form block. The normal Add to cart button is left alone.
 */
final class Product_Page {
	/**
	 * Whether the box was already printed in this request.
	 *
	 * @var bool
	 */
	private $printed = false;

	/** Register hooks. */
	public function register() {
		add_action( 'woocommerce_before_add_to_cart_form', array( $this, 'before_form' ) );
		add_action( 'woocommerce_after_add_to_cart_form', array( $this, 'after_form' ) );
	}

	/** Print the box above the form, for a campaign that asks for it. */
	public function before_form() {
		$this->show( 'before' );
	}

	/** Print the box below the form, for a campaign that asks for it. */
	public function after_form() {
		$this->show( 'after' );
	}

	/**
	 * Print the box for the product being viewed.
	 *
	 * @param string $position `before` or `after` the form.
	 */
	private function show( $position ) {
		if ( $this->printed || ! function_exists( 'is_product' ) || ! is_product() || ! Settings::get( 'enabled' ) ) {
			return;
		}

		// Related products and other loops run the same hooks; only the page's own product counts.
		$product_id = (int) get_queried_object_id();
		$current    = isset( $GLOBALS['product'] ) ? $GLOBALS['product'] : null;
		if ( $product_id < 1 || ! $current instanceof \WC_Product || (int) $current->get_id() !== $product_id ) {
			return;
		}

		$campaign_id = Fbt_Index::campaign_for( $product_id );
		if ( $campaign_id < 1 ) {
			return;
		}
		$campaign = ( new Campaign_Repository() )->find( $campaign_id );
		if ( ! $campaign || 'fbt' !== $campaign['config']['type'] || $position !== $campaign['config']['fbt']['position'] || ! Status::is_live( $campaign['status'] ) ) {
			return;
		}

		$html = Renderer::render( $campaign_id, array( 'anchor' => $product_id ) );
		if ( '' === $html ) {
			return;
		}
		$this->printed = true;
		echo $html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Renderer::render() escapes everything it prints.
	}
}
