<?php
/**
 * BestWebExpert theme compatibility.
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
 * BestWebExpert is a classic theme.
 *
 * - `.wp-singular .entry-content a` (0,2,1) underlines every link in a page, the box's too.
 * - `.entry-content ul` and `ol` (0,1,1) put back the browser's list margin and padding, as heavy
 *   as the baseline reset, so the loading order decided which one won.
 * - Buttons get `line-height: 1` and fields a small shadow.
 * - The header `.bwe-hf` (z-index 999) sticks to the top: `position: sticky` when it is solid,
 *   `fixed` once a transparent header is stuck. It covered the sticky summary and the phone drawer.
 * - The floating WhatsApp button (z-index 900 by default, set in the Customizer) sat on top of the
 *   phone bar and its Add to cart button.
 */
final class Bestwebexpert extends Integration {
	/** The theme's header z-index. */
	const HEADER_Z = 999;

	/** The theme's default WhatsApp button z-index. */
	const WHATSAPP_Z = 900;

	/** The theme's phone menu panel: the box stays below it, so the open menu is never covered. */
	const MENU_Z = 100000;

	/**
	 * Whether BestWebExpert, or a child theme of it, is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return $this->theme_is( 'bestwebexpert' );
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
		wp_add_inline_style( Storefront::HANDLE, self::css( self::top_layer() ) );
		wp_add_inline_script( Storefront::HANDLE, Sticky_Header::script( '.bwe-hf', true ) );
	}

	/**
	 * The highest of the theme's floating parts: its header, or the WhatsApp button when the
	 * merchant raised it above the header. Read from the theme setting, not the theme's code.
	 *
	 * @return int
	 */
	private static function top_layer() {
		return max( self::HEADER_Z, absint( get_theme_mod( 'bwe_wa_z_index', self::WHATSAPP_Z ) ) );
	}

	/**
	 * The style fixes.
	 *
	 * `body:where(...)` keeps the theme check out of the weight: each reset weighs `.mmbb-root` plus
	 * `body` and the element (0,1,2), above the theme's `.entry-content` rules in any loading order and
	 * below the builder's own `.mmbb-root .mmbb-*` rules (0,2,0). Links need the body class itself
	 * (0,2,2) to beat `.wp-singular .entry-content a`; the builder underlines no links of its own
	 * except on keyboard focus, which weighs more.
	 *
	 * @param int $above Z-index of the theme's highest floating part.
	 * @return string
	 */
	public static function css( $above = self::HEADER_Z ) {
		$body  = '.mmbb-theme-bestwebexpert';
		$root  = 'body:where(' . $body . ') .mmbb-root';
		$above = min( max( (int) $above, self::HEADER_Z ), self::MENU_Z - 4 );
		return 'body' . $body . ' .mmbb-root a{text-decoration:none}'
			. $root . ' :is(ul,ol){margin:0;padding:0;list-style:none}'
			. $root . ' :is(h1,h2,h3,h4,h5,h6){clear:none}'
			. $root . ' :where(button,[type=button],[type=submit]){line-height:inherit}'
			. $root . ' :is(button,input,select,textarea){box-shadow:none}'
			. Sticky_Header::offset_rule( $body )
			. Page_Frame::layer_rules( $body, $above );
	}
}
