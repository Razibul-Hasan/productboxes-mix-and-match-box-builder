<?php
/**
 * Woodmart theme compatibility.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility\Themes;

use MixMax\BoxBuilder\Compatibility\Integration;
use MixMax\BoxBuilder\Compatibility\Page_Frame;
use MixMax\BoxBuilder\Compatibility\Sticky_Header;
use MixMax\BoxBuilder\Storefront\Storefront;

defined( 'ABSPATH' ) || exit;

/**
 * WoodMart styles bare tags for its own content, and loads that stylesheet after the box's:
 *
 * - Every `button` is uppercase, with a hover rule (0,2,0) as heavy as the builder's own button
 *   rules, so buttons also turned grey on hover. The builder's button rules are added again with
 *   extra weight, the same file as Elastra's.
 * - Disabled buttons and inputs get `opacity: .6 !important`. That faded the box's own disabled
 *   look and made the hidden checkbox of a required set item show as a grey block.
 * - `li`, `dl`, `dt` and `label` get margins, weights and colours.
 * - The header (z-index 390) covered the phone drawer and the sticky summary. The mobile toolbar
 *   and the "scroll to top" button (z-index 350) covered the phone bar and its button.
 */
final class Woodmart extends Integration {
	/**
	 * Whether Woodmart, or a child theme of it, is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return $this->theme_is( 'woodmart' );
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
		wp_add_inline_script( Storefront::HANDLE, Sticky_Header::script( '.whb-main-header,.whb-clone,.whb-header' ) );
	}

	/**
	 * The style fixes. The element resets weigh `.mmbb-root` plus the element: above the theme's
	 * tag rules in any loading order, and below the builder's own `.mmbb-root .mmbb-*` rules.
	 *
	 * @return string
	 */
	public static function css() {
		$body = '.mmbb-theme-woodmart';
		$root = ':where(' . $body . ') .mmbb-root';
		return $root . ' :is(h1,h2,h3,h4,h5,h6){font-family:inherit;font-style:normal;font-weight:700;text-transform:none}'
			. $root . ' button{margin:0;min-height:0;text-align:center;text-transform:none;letter-spacing:normal}'
			. $root . ' li{margin:0}'
			. $root . ' label{margin:0;color:inherit}'
			. $root . ' dt{color:inherit;font-weight:inherit}'
			. $root . ' :is(b,strong){font-weight:bolder}'
			. $root . ' small{font-size:smaller}'
			. $body . ' .mmbb-root button[disabled]{cursor:not-allowed!important}'
			. $body . ' .mmbb-root .mmbb-btn--max[disabled]{opacity:1!important}'
			. $body . ' .mmbb-root .mmbb-curated__switch input[disabled]{opacity:0!important;cursor:inherit!important}'
			. $body . ' .mmbb-root .mmbb-drawer{z-index:410}'
			. $body . ' .mmbb-root .mmbb-builder__toast{z-index:405}'
			. Sticky_Header::offset_rule( $body )
			// The "scroll to top" button and the mobile toolbar share z-index 350. The button sat on top of Add to cart.
			. Page_Frame::bar_rule( $body, 'z-index:351' )
			// The mobile toolbar is 55px high and fixed to the bottom of the window.
			. '@media (max-width:1024px){' . Page_Frame::bar_rule( $body . '.sticky-toolbar-on', 'bottom:55px' ) . '}';
	}
}
