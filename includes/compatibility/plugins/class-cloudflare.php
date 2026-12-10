<?php
/**
 * Cloudflare (cloudflare) compatibility.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility\Plugins;

use MixMax\BoxBuilder\Compatibility\Box_Pages;
use MixMax\BoxBuilder\Compatibility\Integration;

defined( 'ABSPATH' ) || exit;

/**
 * With Automatic Platform Optimization, the Cloudflare plugin tells the edge to cache every page
 * a logged-out visitor sees. It decides on `init`, before the page is known, so a box page
 * (holding an add-to-cart nonce and live stock) was cached at the edge until a purge. Box pages
 * send `cf-edge-cache: no-cache` instead, which replaces the earlier header.
 */
final class Cloudflare extends Integration {
	/**
	 * Whether the Cloudflare plugin is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return defined( 'CLOUDFLARE_MIN_PHP_VERSION' ) || class_exists( '\Cloudflare\APO\WordPress\Hooks' );
	}

	/** Add the hooks. */
	public function register() {
		add_action( 'template_redirect', array( $this, 'no_edge_cache' ) );
	}

	/** Ask Cloudflare not to cache a page that shows a box. */
	public function no_edge_cache() {
		if ( headers_sent() || ! Box_Pages::is_box_page() ) {
			return;
		}
		header( 'cf-edge-cache: no-cache' );
	}
}
