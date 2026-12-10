<?php
/**
 * Twenty Twenty-One theme compatibility.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility\Themes;

use MixMax\BoxBuilder\Compatibility\Integration;
use MixMax\BoxBuilder\Storefront\Storefront;

defined( 'ABSPATH' ) || exit;

/**
 * Twenty Twenty-One colours every `button:not(:hover):not(:active):not(.has-background)` with
 * its own button colours (0,3,1, and 0,4,1 inside a `.has-background` group), which beat the
 * builder's 0,2,0 button rules: chips, Add to box, the phone bar's summary and the set's
 * thumbnails turned the theme's slate and mint. It also gives every label an 18px size. The
 * button fix is the builder's own button rules with extra weight, the same file as Elastra's.
 */
final class Twenty_Twenty_One extends Integration {
	/**
	 * Whether Twenty Twenty-One, or a child theme of it, is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return $this->theme_is( 'twentytwentyone' );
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
		wp_add_inline_style( Storefront::HANDLE, self::css() . Elastra::button_rules() );
	}

	/**
	 * The other style fixes, at `.mmbb-root` plus the element so the builder's own rules win.
	 *
	 * @return string
	 */
	public static function css() {
		$root = ':where(.mmbb-theme-twentytwentyone) .mmbb-root';
		return $root . ' label{font-size:inherit}'
			. $root . ' button{text-decoration:none}';
	}
}
