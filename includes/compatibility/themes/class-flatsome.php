<?php
/**
 * Flatsome theme compatibility.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility\Themes;

use MixMax\BoxBuilder\Compatibility\Integration;
use MixMax\BoxBuilder\Compatibility\Sticky_Header;
use MixMax\BoxBuilder\Storefront\Storefront;

defined( 'ABSPATH' ) || exit;

/**
 * Flatsome styles bare tags for its own content:
 *
 * - Every `button` is uppercase and letter-spaced with a right and bottom margin, so Add to box
 *   shouted and the buttons no longer filled their cards.
 * - Lists in a column indent each `li` by 1.3em, which pushed the box's slots and set rows right.
 * - Every `dl` is small, uppercase and faded, which changed the Subtotal and Total lines.
 * - Labels are bold with a bottom margin, and images are inline blocks.
 * - The sticky header (z-index 1001) covered the phone drawer and the sticky summary.
 */
final class Flatsome extends Integration {
	/**
	 * Whether Flatsome, or a child theme of it, is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return $this->theme_is( 'flatsome' );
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
		wp_add_inline_script( Storefront::HANDLE, Sticky_Header::script( '.header-wrapper' ) );
	}

	/**
	 * The style fixes. The element resets weigh `.mmbb-root` plus the element: above the theme's
	 * tag rules in any loading order, and below the builder's own `.mmbb-root .mmbb-*` rules.
	 *
	 * @return string
	 */
	public static function css() {
		$body = '.mmbb-theme-flatsome';
		$root = ':where(' . $body . ') .mmbb-root';
		return $root . ' :is(h1,h2,h3,h4,h5,h6){font-family:inherit;font-style:normal;font-weight:700;text-transform:none}'
			. $root . ' button{margin:0;min-height:0;text-align:center;text-transform:none;letter-spacing:normal}'
			. $root . ' li{margin-bottom:0}'
			// Flatsome indents with `.col-inner ul li` (0,1,2), so this one needs a second class.
			. $root . '.mmbb-builder li{margin-left:0}'
			. $root . ' label{margin:0;color:inherit;font-size:inherit;font-weight:inherit}'
			. $root . ' dl{font-size:inherit;opacity:1;text-transform:none}'
			. $root . ' :is(dt,dd){margin:0}'
			. $root . ' small{font-size:smaller}'
			. $body . ' .mmbb-root .mmbb-drawer{z-index:1030}'
			. $body . ' .mmbb-root .mmbb-builder__toast{z-index:1020}'
			// Flatsome publishes a header height too, but it can stay at 0, so the header is measured.
			. Sticky_Header::offset_rule( $body );
	}
}
