<?php
/**
 * REST API blockers: All-In-One Security and Disable REST API.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility\Plugins;

use MixMax\BoxBuilder\Compatibility\Integration;

defined( 'ABSPATH' ) || exit;

/**
 * All-In-One Security ("Disallow unauthorized REST requests") and Disable REST API (strict
 * rules for logged-out visitors) refuse every REST route a guest calls unless it is allowed.
 * The storefront sends shopper events to `mmbb/v1/events`, protected by its own nonce, so with
 * either blocker on, Analytics stayed empty. Adding a box goes through wc-ajax and was not
 * affected. Only that one route is let through; the admin routes still need a logged-in admin.
 */
final class Rest_Guards extends Integration {
	/** The one guest route of this plugin. */
	const ROUTE = '/mmbb/v1/events';

	/**
	 * Whether either blocker is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return defined( 'AIO_WP_SECURITY_VERSION' ) || class_exists( '\BinaryTemplar\DisableRestApi\Dispatch_Guard' ) || class_exists( 'Disable_REST_API' );
	}

	/** Add the hooks. */
	public function register() {
		add_filter( 'aios_whitelisted_rest_routes', array( $this, 'aios_allow' ) );
		add_filter( 'disable_rest_api_bypass', array( $this, 'dra_allow' ), 20, 2 );
	}

	/**
	 * All-In-One Security matches a whitelisted prefix followed by a slash ("mmbb" allows "mmbb/v1/events").
	 *
	 * @param mixed $routes Whitelisted routes.
	 * @return array
	 */
	public function aios_allow( $routes ) {
		$routes   = is_array( $routes ) ? $routes : array_filter( array_map( 'trim', explode( ',', (string) $routes ) ) );
		$routes[] = 'mmbb'; // AIOS needs a slash after the prefix, so the namespace is listed; admin routes keep their own permission check.
		return array_values( array_unique( $routes ) );
	}

	/**
	 * Disable REST API: let the events route through.
	 *
	 * @param bool             $bypass  Whether to skip its check.
	 * @param \WP_REST_Request $request Request.
	 * @return bool
	 */
	public function dra_allow( $bypass, $request = null ) {
		if ( $bypass || ! $request instanceof \WP_REST_Request ) {
			return $bypass;
		}
		return 0 === strpos( (string) $request->get_route(), self::ROUTE );
	}
}
