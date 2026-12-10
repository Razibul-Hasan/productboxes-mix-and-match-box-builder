<?php
/**
 * Autoptimize (autoptimize) compatibility.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility\Plugins;

use MixMax\BoxBuilder\Compatibility\Box_Pages;
use MixMax\BoxBuilder\Compatibility\Integration;

defined( 'ABSPATH' ) || exit;

/**
 * Autoptimize aggregates and defers JavaScript, and can defer inline scripts. The box payload is
 * an inline script, so with "defer inline JS" the bundle ran before `window.mmbbBuilders` existed;
 * with aggregation React could end up after the bundle. Autoptimize also minifies excluded files
 * again by default, and the box bundle is already minified.
 *
 * On a page with a box, the box scripts, the WordPress scripts they need and the inline payload
 * are excluded, and the bundle counts as already minified.
 */
final class Autoptimize extends Integration {
	/**
	 * Whether Autoptimize is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return defined( 'AUTOPTIMIZE_PLUGIN_VERSION' );
	}

	/** Add the hooks. */
	public function register() {
		add_filter( 'autoptimize_filter_js_exclude', array( $this, 'exclude' ), 20, 2 );
		add_filter( 'autoptimize_filter_js_consider_minified', array( $this, 'consider_minified' ), 20 );
	}

	/**
	 * Whether the page Autoptimize is working on holds a box.
	 *
	 * @param string $content Page HTML.
	 * @return bool
	 */
	private function has_box( $content ) {
		if ( is_string( $content ) && '' !== $content ) {
			return false !== strpos( $content, 'mmbbBuilders' );
		}
		return Box_Pages::scripts_loaded();
	}

	/**
	 * Add the box scripts to Autoptimize's JS exclusions.
	 *
	 * @param string|array $exclude Comma-separated list, or an array keyed by fragment.
	 * @param string       $content Page HTML.
	 * @return string|array
	 */
	public function exclude( $exclude, $content = '' ) {
		if ( ! $this->has_box( $content ) ) {
			return $exclude;
		}
		$fragments = array_merge( Box_Pages::script_paths(), Box_Pages::INLINE_MARKERS );
		if ( is_array( $exclude ) ) {
			// Autoptimize's array form is keyed by fragment; a value of "remove" drops the script.
			foreach ( $fragments as $fragment ) {
				if ( ! isset( $exclude[ $fragment ] ) ) {
					$exclude[ $fragment ] = '';
				}
			}
			return $exclude;
		}
		return Box_Pages::add_to_list( (string) $exclude, $fragments );
	}

	/**
	 * Treat the box bundle as minified, so Autoptimize does not minify it again.
	 *
	 * @param array|false $paths File path fragments, or false for none.
	 * @return array
	 */
	public function consider_minified( $paths ) {
		$paths = is_array( $paths ) ? $paths : array();
		$build = Box_Pages::build_path();
		// Autoptimize compares file system paths here, which use backslashes on Windows.
		$paths[] = $build;
		$paths[] = str_replace( '/', '\\', $build );
		$paths[] = basename( MMBB_PATH ) . DIRECTORY_SEPARATOR . 'build' . DIRECTORY_SEPARATOR;
		return array_values( array_unique( $paths ) );
	}
}
