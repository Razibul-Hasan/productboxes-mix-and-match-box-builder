<?php
/**
 * Page wrappers and floating parts of themes that need no other fix.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility\Themes;

use MixMax\BoxBuilder\Compatibility\Integration;
use MixMax\BoxBuilder\Compatibility\Page_Frame;
use MixMax\BoxBuilder\Storefront\Storefront;

defined( 'ABSPATH' ) || exit;

/**
 * - Storefront, Twenty Ten, Twenty Thirteen, Twenty Nineteen and Twenty Twenty put the content in a
 *   wrapper with `overflow: hidden`, so the phone bar with the total and Add to cart did not stay on
 *   the screen.
 * - Storefront also has a phone menu, 69px high, at the bottom of the window. It covered the bar and
 *   the buttons of the phone drawer.
 * - Ipsum pins a search button to the bottom of the window, on top of Add to cart.
 */
final class Page_Frames extends Integration {
	/**
	 * Whether one of these themes, or a child theme of one, is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return '' !== $this->active_css();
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
		wp_add_inline_style( Storefront::HANDLE, $this->active_css() );
	}

	/**
	 * The fixes of the active theme, or an empty string.
	 *
	 * @return string
	 */
	private function active_css() {
		foreach ( self::css() as $theme => $css ) {
			if ( $this->theme_is( $theme ) ) {
				return $css;
			}
		}
		return '';
	}

	/**
	 * The style fixes of every theme.
	 *
	 * @return array<string, string> CSS, keyed by theme folder.
	 */
	public static function css() {
		$storefront = '.mmbb-theme-storefront';
		return array(
			'storefront'     => Page_Frame::scroll_rule( $storefront . ' #page', true )
				. Page_Frame::layer_rules( $storefront, 9999 )
				. '@media (max-width:767px){' . Page_Frame::bar_rule( $storefront, 'bottom:69px' ) . '}',
			'twentyten'      => Page_Frame::scroll_rule( '.mmbb-theme-twentyten #main' ),
			'twentythirteen' => Page_Frame::scroll_rule( '.mmbb-theme-twentythirteen #primary', true ),
			'twentynineteen' => Page_Frame::scroll_rule( '.mmbb-theme-twentynineteen #content' ),
			'twentytwenty'   => Page_Frame::scroll_rule( '.mmbb-theme-twentytwenty #site-content' ),
			'ipsum'          => Page_Frame::layer_rules( '.mmbb-theme-ipsum', 98 ),
		);
	}
}
