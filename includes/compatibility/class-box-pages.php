<?php
/**
 * Which pages show a box, and which scripts a box needs, for cache and optimizer integrations.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility;

use MixMax\BoxBuilder\Assets;
use MixMax\BoxBuilder\Campaigns\Fbt_Index;
use MixMax\BoxBuilder\Storefront\Storefront;

defined( 'ABSPATH' ) || exit;

/**
 * A box page carries the shopper's stock, prices and add-to-cart nonce, so a page cache must not
 * keep it, and a JavaScript optimizer must leave its scripts in their order.
 */
final class Box_Pages {
	/** Script handles of this plugin's storefront. */
	const HANDLES = array( Storefront::HANDLE, Assets::HANDLE );

	/** Text that only appears in this plugin's inline scripts (the box payload and money format). */
	const INLINE_MARKERS = array( 'mmbbBuilders', 'mmbbMoneySettings', 'mmbb-storefront' );

	/**
	 * Whether the current request shows a box: a page with the block or shortcode, or a product
	 * page with a "frequently bought together" box. Call on `template_redirect` or later.
	 *
	 * @return bool
	 */
	public static function is_box_page() {
		if ( is_admin() || ! is_singular() ) {
			return false;
		}
		$post = get_queried_object();
		if ( ! $post instanceof \WP_Post ) {
			return false;
		}
		if ( has_block( 'mmbb/box-builder', $post ) || has_shortcode( (string) $post->post_content, 'mmbb_box' ) ) {
			return true;
		}
		if ( 'product' === $post->post_type && class_exists( Fbt_Index::class ) ) {
			return (bool) Fbt_Index::campaign_for( (int) $post->ID );
		}
		return false;
	}

	/**
	 * Whether this page loads the box scripts. Optimizers rewrite the page at the end of the
	 * request, after the scripts are printed, so this is the cheapest reliable check then.
	 *
	 * @return bool
	 */
	public static function scripts_loaded() {
		foreach ( self::HANDLES as $handle ) {
			if ( wp_script_is( $handle, 'done' ) || wp_script_is( $handle, 'enqueued' ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Path fragments of every script a box needs: this plugin's build folder and the WordPress
	 * scripts it depends on (React, wp-element, i18n…). An optimizer that defers or combines
	 * those, but not the box bundle, makes the bundle run before React exists.
	 *
	 * @return string[] Fragments such as "wp-content/plugins/<folder>/build/" and "wp-includes/js/dist/element".
	 */
	public static function script_paths() {
		$paths = array( self::build_path() );
		$wp    = wp_scripts();
		$seen  = array();
		$queue = self::HANDLES;
		while ( $queue ) {
			$handle = array_shift( $queue );
			if ( isset( $seen[ $handle ] ) || ! isset( $wp->registered[ $handle ] ) ) {
				continue;
			}
			$seen[ $handle ] = true;
			$script          = $wp->registered[ $handle ];
			if ( is_string( $script->src ) && '' !== $script->src ) {
				$path = wp_parse_url( $script->src, PHP_URL_PATH );
				if ( is_string( $path ) && '' !== $path ) {
					// Leave out ".min.js" / ".js" so the fragment still matches a renamed or minified copy.
					$paths[] = preg_replace( '/(\.min)?\.js$/', '', ltrim( $path, '/' ) );
				}
			}
			$queue = array_merge( $queue, (array) $script->deps );
		}
		return array_values( array_unique( array_filter( $paths ) ) );
	}

	/**
	 * This plugin's build folder as a URL path, such as "wp-content/plugins/<folder>/build/".
	 *
	 * @return string
	 */
	public static function build_path() {
		$path = wp_parse_url( MMBB_URL . 'build/', PHP_URL_PATH );
		return is_string( $path ) ? ltrim( $path, '/' ) : 'build/';
	}

	/**
	 * Whether a script tag or URL belongs to a box: a path from script_paths() or an inline marker.
	 *
	 * @param string $text Script tag, URL or inline code.
	 * @return bool
	 */
	public static function is_box_script( $text ) {
		$text = (string) $text;
		foreach ( array_merge( self::script_paths(), self::INLINE_MARKERS ) as $needle ) {
			if ( '' !== $needle && false !== strpos( $text, $needle ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Add fragments to an exclusion list that may be an array or a comma-separated string.
	 *
	 * @param mixed    $items_in      Existing list.
	 * @param string[] $fragments Fragments to add.
	 * @return array|string Same shape as given (array when it was neither).
	 */
	public static function add_to_list( $items_in, array $fragments ) {
		if ( is_string( $items_in ) ) {
			$items = array_filter( array_map( 'trim', explode( ',', $items_in ) ) );
			return implode( ', ', array_unique( array_merge( $items, $fragments ) ) );
		}
		$items_in = is_array( $items_in ) ? $items_in : array();
		return array_values( array_unique( array_merge( $items_in, $fragments ) ) );
	}
}
