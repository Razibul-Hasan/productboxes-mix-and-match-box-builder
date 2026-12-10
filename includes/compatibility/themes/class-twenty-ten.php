<?php
/**
 * Twenty Ten theme compatibility.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility\Themes;

use MixMax\BoxBuilder\Compatibility\Integration;
use MixMax\BoxBuilder\Storefront\Storefront;

defined( 'ABSPATH' ) || exit;

/**
 * Twenty Ten styles its content by ID: `#content h2` is black with a 20px margin, `#content p`
 * has a 24px margin and `#content input` a grey 16px font (1,0,1). An ID beats any number of
 * classes, so the designs with a dark or coloured header (Gift, Bold, Night) got a black
 * headline that could not be read. The resets below weigh 1,1,1, and the builder's own values
 * come back after them at 1,2,0 from build/text-boost.css.
 */
final class Twenty_Ten extends Integration {
	/**
	 * Whether Twenty Ten, or a child theme of it, is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return $this->theme_is( 'twentyten' );
	}

	/** Add the hooks. */
	public function register() {
		add_action( 'wp_enqueue_scripts', array( $this, 'style' ), 20 );
	}

	/** Add the fixes after the storefront stylesheet, only where a box renders. */
	public function style() {
		if ( ! wp_style_is( Storefront::HANDLE, 'enqueued' ) && ! wp_style_is( Storefront::HANDLE, 'registered' ) ) {
			return;
		}
		wp_add_inline_style( Storefront::HANDLE, self::css() . self::text_rules() );
	}

	/**
	 * The resets. `:is(.mmbb-root,#mmbb-boost)` matches every builder and weighs as an ID.
	 *
	 * @return string
	 */
	public static function css() {
		$id = '.mmbb-root:is(.mmbb-root,#mmbb-boost)';
		return $id . ' :is(h1,h2,h3,h4,h5,h6){margin:0;color:inherit;line-height:inherit}'
			. $id . ' :is(p,ul,ol,dd){margin-bottom:0}'
			. $id . ' :is(input,textarea){color:inherit;font-size:inherit;line-height:inherit}';
	}

	/**
	 * The builder's own margins, text colours, font sizes and line heights, with ID weight.
	 *
	 * @return string CSS, or '' when the build file is missing.
	 */
	public static function text_rules() {
		$file = MMBB_PATH . 'build/text-boost.css';
		if ( ! is_readable( $file ) ) {
			return '';
		}
		// phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- A local build file, not a remote URL.
		$css = file_get_contents( $file );
		return is_string( $css ) ? $css : '';
	}
}
