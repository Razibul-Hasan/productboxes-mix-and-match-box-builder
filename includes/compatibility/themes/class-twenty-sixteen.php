<?php
/**
 * Twenty Sixteen theme compatibility.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility\Themes;

use MixMax\BoxBuilder\Compatibility\Integration;
use MixMax\BoxBuilder\Storefront\Storefront;

defined( 'ABSPATH' ) || exit;

/**
 * Twenty Sixteen puts every `.entry-content h4` in spaced-out capitals. That weighs the same
 * as the baseline resets (0,1,1) and prints after them, so product names in the box were
 * stretched. The builder's h4 headings are named here, at the weight of its own rules.
 */
final class Twenty_Sixteen extends Integration {
	/**
	 * Whether Twenty Sixteen, or a child theme of it, is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return $this->theme_is( 'twentysixteen' );
	}

	/** Add the hooks. */
	public function register() {
		add_action( 'wp_enqueue_scripts', array( $this, 'style' ), 20 );
	}

	/** Add the fix after the storefront stylesheet, only where a box renders. */
	public function style() {
		if ( ! wp_style_is( Storefront::HANDLE, 'enqueued' ) && ! wp_style_is( Storefront::HANDLE, 'registered' ) ) {
			return;
		}
		wp_add_inline_style( Storefront::HANDLE, self::css() );
	}

	/**
	 * The style fix.
	 *
	 * @return string
	 */
	public static function css() {
		return '.mmbb-root .mmbb-tile__name,.mmbb-root .mmbb-flow__itemshead h4{letter-spacing:normal;text-transform:none}';
	}
}
