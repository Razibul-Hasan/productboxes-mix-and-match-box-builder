<?php
/**
 * Bricks theme compatibility.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility\Themes;

use MixMax\BoxBuilder\Compatibility\Integration;
use MixMax\BoxBuilder\Compatibility\Sticky_Header;
use MixMax\BoxBuilder\Storefront\Storefront;

defined( 'ABSPATH' ) || exit;

/**
 * Bricks makes every `button` inherit its text alignment, so a button label that wraps moved to the
 * left, gives every `label` its light text colour and a bottom margin, spaces captions, and keeps its sticky header
 * (z-index 998) above the phone drawer and the sticky summary.
 */
final class Bricks extends Integration {
	/**
	 * Whether Bricks, or a child theme of it, is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return $this->theme_is( 'bricks' );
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
		wp_add_inline_script( Storefront::HANDLE, Sticky_Header::script( '#brx-header' ) );
	}

	/**
	 * The style fixes. The element resets weigh `.mmbb-root` plus the element: above the theme's
	 * tag rules in any loading order, and below the builder's own `.mmbb-root .mmbb-*` rules.
	 *
	 * @return string
	 */
	public static function css() {
		$body = '.mmbb-theme-bricks';
		$root = ':where(' . $body . ') .mmbb-root';
		return $root . ' :is(h1,h2,h3,h4,h5,h6){font-family:inherit;font-style:normal;font-weight:700;text-transform:none}'
			. $root . ' button{margin:0;min-height:0;text-align:center;text-transform:none;letter-spacing:normal}'
			. $root . ' label{margin:0;color:inherit}'
			. $root . ' figcaption{margin:0}'
			. $root . ' small{font-size:smaller}'
			. $body . ' .mmbb-root .mmbb-drawer{z-index:1030}'
			. $body . ' .mmbb-root .mmbb-builder__toast{z-index:1020}'
			. Sticky_Header::offset_rule( $body );
	}
}
