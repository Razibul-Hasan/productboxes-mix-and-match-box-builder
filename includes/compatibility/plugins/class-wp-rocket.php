<?php
/**
 * WP Rocket compatibility.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility\Plugins;

use MixMax\BoxBuilder\Compatibility\Box_Pages;
use MixMax\BoxBuilder\Compatibility\Integration;

defined( 'ABSPATH' ) || exit;

/**
 * WP Rocket caches pages and can combine, defer and delay JavaScript and remove "unused" CSS.
 *
 * - "Delay JavaScript" holds every script back until the shopper moves or taps, so the box stayed
 *   on "Loading your box…" until then. Combine and defer can also run the box bundle away from
 *   React or its payload. The box scripts are left out of all three.
 * - "Remove Unused CSS" keeps only the rules used by the page as it loads. The drawer, filled
 *   slots and other states appear later, so the box's styles are kept.
 * - A cached page kept an add-to-cart nonce and stock numbers after they expired. Pages with a
 *   box are not cached.
 */
final class Wp_Rocket extends Integration {
	/**
	 * Whether WP Rocket is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return defined( 'WP_ROCKET_VERSION' );
	}

	/** Add the hooks. */
	public function register() {
		add_filter( 'rocket_delay_js_exclusions', array( $this, 'exclude_scripts' ) );
		add_filter( 'rocket_exclude_defer_js', array( $this, 'exclude_files' ) );
		add_filter( 'rocket_exclude_js', array( $this, 'exclude_files' ) );
		add_filter( 'rocket_excluded_inline_js_content', array( $this, 'exclude_inline' ) );
		add_filter( 'rocket_defer_inline_exclusions', array( $this, 'exclude_inline' ) );
		add_filter( 'rocket_rucss_external_exclusions', array( $this, 'keep_styles' ) );
		add_filter( 'rocket_rucss_inline_content_exclusions', array( $this, 'keep_inline_styles' ) );
		add_action( 'template_redirect', array( $this, 'no_cache' ) );
	}

	/**
	 * Keep box scripts and their inline data out of "Delay JavaScript". It matches whole tags.
	 *
	 * @param mixed $excluded Patterns from WP Rocket and other code.
	 * @return mixed
	 */
	public function exclude_scripts( $excluded ) {
		return $this->add( $excluded, array_merge( Box_Pages::script_paths(), Box_Pages::INLINE_MARKERS ) );
	}

	/**
	 * Keep box script files out of defer, minify and combine. These match file URLs.
	 *
	 * @param mixed $excluded Patterns from WP Rocket and other code.
	 * @return mixed
	 */
	public function exclude_files( $excluded ) {
		return $this->add( $excluded, Box_Pages::script_paths() );
	}

	/**
	 * Keep the box payload out of combined and deferred inline scripts.
	 *
	 * @param mixed $excluded Text from WP Rocket and other code.
	 * @return mixed
	 */
	public function exclude_inline( $excluded ) {
		return $this->add( $excluded, Box_Pages::INLINE_MARKERS );
	}

	/**
	 * Keep the box stylesheets when unused CSS is removed.
	 *
	 * @param mixed $excluded Patterns from WP Rocket and other code.
	 * @return mixed
	 */
	public function keep_styles( $excluded ) {
		return $this->add( $excluded, array( Box_Pages::build_path() ) );
	}

	/**
	 * Keep the box's inline design variables and theme fixes when unused CSS is removed.
	 *
	 * @param mixed $excluded Text from WP Rocket and other code.
	 * @return mixed
	 */
	public function keep_inline_styles( $excluded ) {
		return $this->add( $excluded, array( '.mmbb-' ) );
	}

	/** Do not cache a page that shows a box. */
	public function no_cache() {
		if ( Box_Pages::is_box_page() && ! defined( 'DONOTCACHEPAGE' ) ) {
			define( 'DONOTCACHEPAGE', true ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedConstantFound -- The constant page caches read.
		}
	}

	/**
	 * Add to a list, only on a page that loads the box.
	 *
	 * @param mixed    $excluded  Existing list.
	 * @param string[] $fragments Text to add.
	 * @return mixed
	 */
	private function add( $excluded, array $fragments ) {
		return Box_Pages::scripts_loaded() ? Box_Pages::add_to_list( $excluded, $fragments ) : $excluded;
	}
}
