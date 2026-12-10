<?php
/**
 * LiteSpeed Cache (litespeed-cache) compatibility.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility\Plugins;

use MixMax\BoxBuilder\Compatibility\Box_Pages;
use MixMax\BoxBuilder\Compatibility\Integration;

defined( 'ABSPATH' ) || exit;

/**
 * LiteSpeed Cache can minify, combine, defer and delay JavaScript, inline scripts included, and
 * keeps pages for a week by default.
 *
 * - The box bundle is already minified; minifying it again, or deferring it, React or the inline
 *   payload separately, changed their order and the box never appeared. On a page with a box,
 *   those scripts are left out of JS minify, combine, defer and delay.
 * - A cached box page kept an add-to-cart nonce long after it expired (24 hours at most), and
 *   "reload" served the same cached page, so the box could not be added until a purge. Box pages
 *   are not cached.
 */
final class Litespeed_Cache extends Integration {
	/**
	 * Whether LiteSpeed Cache is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return defined( 'LSCWP_V' );
	}

	/** Add the hooks. */
	public function register() {
		add_filter( 'litespeed_optimize_js_excludes', array( $this, 'exclude' ) );
		add_filter( 'litespeed_optm_js_defer_exc', array( $this, 'exclude' ) );
		add_action( 'template_redirect', array( $this, 'no_cache' ) );
	}

	/**
	 * Add the box scripts to a LiteSpeed JS exclusion list, on pages with a box.
	 *
	 * @param mixed $excludes List from LiteSpeed's settings and other code.
	 * @return mixed
	 */
	public function exclude( $excludes ) {
		if ( ! Box_Pages::scripts_loaded() ) {
			return $excludes;
		}
		return Box_Pages::add_to_list( $excludes, array_merge( Box_Pages::script_paths(), Box_Pages::INLINE_MARKERS ) );
	}

	/** Do not cache a page that shows a box. */
	public function no_cache() {
		if ( Box_Pages::is_box_page() ) {
			do_action( 'litespeed_control_set_nocache', 'Mix and Max box page: holds a cart nonce and live stock' ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound -- LiteSpeed's own API action.
		}
	}
}
