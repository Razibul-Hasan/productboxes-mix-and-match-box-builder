<?php
/**
 * YayMail – WooCommerce Email Customizer (yaymail) compatibility.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility\Plugins;

use MixMax\BoxBuilder\Compatibility\Integration;

defined( 'ABSPATH' ) || exit;

/**
 * YayMail builds emails from its own elements and does not fire WooCommerce's
 * `woocommerce_email_before_order_table` / `..._after_order_table` unless the merchant adds a
 * Hook element. Those actions tell this plugin which email is rendering, so with YayMail the
 * email settings were ignored: box contents always listed, and the gift to/from/message and
 * "Prices hidden" lines (meant for the merchant's New order email only) shown in customer emails.
 *
 * The same context is set when YayMail starts rendering an order email and cleared once the
 * email content is finished.
 */
final class Yaymail extends Integration {
	/**
	 * Whether YayMail is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return defined( 'YAYMAIL_VERSION' ) || class_exists( '\YayMail\YayMail' ) || function_exists( 'yaymail_get_element' );
	}

	/** Add the hooks. */
	public function register() {
		add_filter( 'yaymail_template_rendering_args', array( $this, 'begin' ), 5 );
		add_filter( 'woocommerce_mail_content', array( $this, 'end' ), 1 );
	}

	/**
	 * Start the email context for a top-level YayMail order email.
	 *
	 * @param array $args YayMail rendering arguments.
	 * @return array Unchanged.
	 */
	public function begin( $args ) {
		if ( ! is_array( $args ) || ! empty( $args['is_nested'] ) ) {
			return $args;
		}
		$data  = isset( $args['render_data'] ) && is_array( $args['render_data'] ) ? $args['render_data'] : array();
		$email = isset( $data['email'] ) ? $data['email'] : null;
		$order = isset( $data['order'] ) ? $data['order'] : null;
		if ( ! $email instanceof \WC_Email || ! $order instanceof \WC_Order ) {
			return $args;
		}
		do_action( 'mmbb_email_begin', $order, ! $email->is_customer_email(), 'plain' === $email->get_email_type(), $email );
		return $args;
	}

	/**
	 * Clear the context once an email is finished.
	 *
	 * @param string $content Email content.
	 * @return string Unchanged.
	 */
	public function end( $content ) {
		do_action( 'mmbb_email_end', null, false, false, null );
		return $content;
	}
}
