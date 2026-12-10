<?php
/**
 * W3 Total Cache (w3-total-cache) compatibility.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility\Plugins;

use MixMax\BoxBuilder\Compatibility\Box_Pages;
use MixMax\BoxBuilder\Compatibility\Integration;

defined( 'ABSPATH' ) || exit;

/**
 * W3 Total Cache's automatic JS minify rewrites and groups script tags, and its page cache can be
 * set to keep pages longer than a nonce lives.
 *
 * - The box scripts and the WordPress scripts they need are left out of tag minification, so
 *   the already-minified bundle is not minified again and keeps its place after React.
 * - Pages with a box are not page-cached (DONOTCACHEPAGE), because they carry an add-to-cart nonce.
 */
final class W3_Total_Cache extends Integration {
	/**
	 * Whether W3 Total Cache is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return defined( 'W3TC' ) || defined( 'W3TC_VERSION' );
	}

	/** Add the hooks. */
	public function register() {
		add_filter( 'w3tc_minify_js_do_tag_minification', array( $this, 'minify_tag' ), 20, 3 );
		add_action( 'template_redirect', array( $this, 'no_cache' ) );
	}

	/**
	 * Leave the box scripts alone.
	 *
	 * @param bool   $minify     Whether to minify this tag.
	 * @param string $script_tag Script tag.
	 * @param string $file       Script file.
	 * @return bool
	 */
	public function minify_tag( $minify, $script_tag, $file = '' ) {
		if ( ! $minify || ! Box_Pages::scripts_loaded() ) {
			return $minify;
		}
		return Box_Pages::is_box_script( $file ) || Box_Pages::is_box_script( $script_tag ) ? false : $minify;
	}

	/** Do not page-cache a page that shows a box. */
	public function no_cache() {
		if ( Box_Pages::is_box_page() && ! defined( 'DONOTCACHEPAGE' ) ) {
			define( 'DONOTCACHEPAGE', true ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedConstantFound -- The constant page caches read.
		}
	}
}
