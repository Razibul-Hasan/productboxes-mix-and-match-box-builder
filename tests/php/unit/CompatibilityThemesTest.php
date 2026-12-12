<?php
/**
 * Theme integrations: the style fixes stay inside the builder, for the one theme they belong to.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Tests\Unit;

defined( 'ABSPATH' ) || exit;

use MixMax\BoxBuilder\Autoloader;
use MixMax\BoxBuilder\Compatibility\Page_Frame;
use MixMax\BoxBuilder\Compatibility\Sticky_Header;
use MixMax\BoxBuilder\Compatibility\Themes\Astra;
use MixMax\BoxBuilder\Compatibility\Themes\Bestwebexpert;
use MixMax\BoxBuilder\Compatibility\Themes\Bricks;
use MixMax\BoxBuilder\Compatibility\Themes\Divi;
use MixMax\BoxBuilder\Compatibility\Themes\Flatsome;
use MixMax\BoxBuilder\Compatibility\Themes\Generic;
use MixMax\BoxBuilder\Compatibility\Themes\Inspiro;
use MixMax\BoxBuilder\Compatibility\Themes\Page_Frames;
use MixMax\BoxBuilder\Compatibility\Themes\Twenty_Ten;
use MixMax\BoxBuilder\Compatibility\Themes\Woodmart;
use PHPUnit\Framework\TestCase;

require_once dirname( __DIR__, 3 ) . '/includes/class-autoloader.php';
Autoloader::register();

/** Guards the CSS of the Flatsome, WoodMart, Bricks and BestWebExpert integrations. */
final class CompatibilityThemesTest extends TestCase {
	/**
	 * Each theme's fixes, its body class and the z-index of its sticky header.
	 *
	 * @return array<string, array>
	 */
	public static function themes() {
		return array(
			'flatsome' => array( Flatsome::css(), '.mmbb-theme-flatsome', 1020 ),
			'woodmart' => array( Woodmart::css(), '.mmbb-theme-woodmart', 390 ),
			'bricks'   => array( Bricks::css(), '.mmbb-theme-bricks', 998 ),
			'bwe'      => array( Bestwebexpert::css(), '.mmbb-theme-bestwebexpert', 999 ),
		);
	}

	/**
	 * Every selector names the theme and the builder, so the theme's own page is left alone.
	 *
	 * @dataProvider themes
	 * @param string $css  Style fixes.
	 * @param string $body Theme body class.
	 */
	public function test_every_rule_is_scoped( $css, $body ) {
		$this->assertSame( substr_count( $css, '{' ), substr_count( $css, '}' ) );
		preg_match_all( '/([^{}]+)\{/', $css, $found );
		$this->assertNotEmpty( $found[1] );
		foreach ( $found[1] as $selector ) {
			if ( '@' === $selector[0] ) {
				continue;
			}
			$this->assertStringContainsString( $body, $selector );
			$this->assertStringContainsString( '.mmbb-root', $selector );
		}
	}

	/**
	 * The phone drawer opens above the theme's sticky header.
	 *
	 * @dataProvider themes
	 * @param string $css    Style fixes.
	 * @param string $body   Theme body class.
	 * @param int    $header Z-index of the theme's header.
	 */
	public function test_drawer_is_above_the_header( $css, $body, $header ) {
		$this->assertSame( 1, preg_match( '/' . preg_quote( $body, '/' ) . ' \.mmbb-root \.mmbb-drawer\{z-index:(\d+)\}/', $css, $found ) );
		$this->assertGreaterThan( $header, (int) $found[1] );
	}

	/** Themes that do not publish their header height use the measured one. */
	public function test_sticky_summary_uses_the_measured_header() {
		$this->assertStringContainsString( 'var(' . Sticky_Header::VARIABLE . ',0px)', Woodmart::css() );
		$this->assertStringContainsString( 'var(' . Sticky_Header::VARIABLE . ',0px)', Bricks::css() );
		// Flatsome publishes a height as well, but it can stay at 0.
		$this->assertStringContainsString( 'var(' . Sticky_Header::VARIABLE . ',0px)', Flatsome::css() );
		$this->assertStringContainsString( 'var(' . Sticky_Header::VARIABLE . ',0px)', Inspiro::css() );
		$this->assertStringContainsString( 'var(' . Sticky_Header::VARIABLE . ',0px)', Bestwebexpert::css() );
	}

	/** Every part of the box that sticks near the top stays below a fixed header, not only the summary. */
	public function test_all_sticky_parts_stay_below_the_header() {
		foreach ( array( Flatsome::css(), Woodmart::css(), Bricks::css(), Divi::css(), Inspiro::css(), Bestwebexpert::css() ) as $css ) {
			foreach ( array( '.mmbb-builder__aside,', '.mmbb-curated__stage,', '.mmbb-pdp__gallery,', '.mmbb-flow__preview{top:calc(' ) as $part ) {
				$this->assertStringContainsString( $part, $css );
			}
		}
	}

	/** A theme's floating buttons and menus stay below the phone bar, and the bar below the drawer. */
	public function test_phone_bar_is_above_floating_parts() {
		$frames = Page_Frames::css();
		$cases  = array(
			array( Woodmart::css(), '.mmbb-theme-woodmart', 350 ),
			array( Astra::css(), '.mmbb-theme-astra', 99 ),
			array( Inspiro::css(), '.mmbb-theme-inspiro', 9990 ),
			array( Bestwebexpert::css(), '.mmbb-theme-bestwebexpert', 999 ),
			array( Bestwebexpert::css( 5000 ), '.mmbb-theme-bestwebexpert', 5000 ),
			array( $frames['storefront'], '.mmbb-theme-storefront', 9999 ),
			array( $frames['ipsum'], '.mmbb-theme-ipsum', 10 ),
		);
		foreach ( $cases as list( $css, $body, $floating ) ) {
			$start = preg_quote( $body . ' .mmbb-root ', '/' );
			$this->assertSame( 1, preg_match( '/' . $start . preg_quote( Page_Frame::BARS, '/' ) . '\{z-index:(\d+)\}/', $css, $bar ), $body );
			$this->assertSame( 1, preg_match( '/' . $start . '\.mmbb-drawer\{z-index:(\d+)\}/', $css, $drawer ), $body );
			$this->assertGreaterThan( $floating, (int) $bar[1] );
			$this->assertGreaterThan( (int) $bar[1], (int) $drawer[1] );
		}
	}

	/** A menu fixed to the bottom of the window lifts all three phone bars. */
	public function test_phone_bar_sits_above_a_fixed_menu() {
		$this->assertStringContainsString( '.sticky-toolbar-on .mmbb-root ' . Page_Frame::BARS . '{bottom:55px}', Woodmart::css() );
		$this->assertStringContainsString( Page_Frame::BARS . '{bottom:69px}', Page_Frames::css()['storefront'] );
		foreach ( array( 'mmbb-builder__bar', 'mmbb-curated__footer', 'mmbb-quiz__footer' ) as $bar ) {
			$this->assertStringContainsString( $bar, Page_Frame::BARS );
		}
	}

	/** Wrappers that hide their overflow would stop the phone bar from sticking. */
	public function test_wrappers_clip_instead_of_hide() {
		foreach ( array( 'storefront', 'twentyten', 'twentythirteen', 'twentynineteen', 'twentytwenty' ) as $theme ) {
			$css = Page_Frames::css()[ $theme ];
			$this->assertStringStartsWith( '.mmbb-theme-' . $theme . ' #', $css );
			$this->assertMatchesRegularExpression( '/overflow(-x)?:clip/', $css );
			$this->assertStringContainsString( 'display:flow-root', $css );
		}
	}

	/** Every theme: capitals and spaced letters on bare buttons and headings stay out of the builder. */
	public function test_baseline_resets_text_style() {
		$this->assertStringContainsString( '.mmbb-root button{letter-spacing:normal;text-transform:none}', Generic::css() );
		$this->assertStringContainsString( 'letter-spacing:inherit;text-transform:inherit}', Generic::css() );
		// Low weight only: a builder class in here would fight the designs' own rules.
		$this->assertStringNotContainsString( '.mmbb-root .mmbb-', Generic::css() );
	}

	/** Twenty Ten styles its content by ID, so every reset carries an ID too. */
	public function test_twenty_ten_resets_weigh_as_an_id() {
		preg_match_all( '/([^{}]+)\{/', Twenty_Ten::css(), $found );
		$this->assertCount( 3, $found[1] );
		foreach ( $found[1] as $selector ) {
			$this->assertStringStartsWith( '.mmbb-root:is(.mmbb-root,#mmbb-boost) ', $selector );
		}
	}

	/** BestWebExpert underlines content links with `.wp-singular .entry-content a` (0,2,1). */
	public function test_bestwebexpert_link_reset_outweighs_content_links() {
		$this->assertStringContainsString( 'body.mmbb-theme-bestwebexpert .mmbb-root a{text-decoration:none}', Bestwebexpert::css() );
	}

	/** A WhatsApp button raised in the Customizer stays below the box; the open phone menu stays above it. */
	public function test_bestwebexpert_layers_follow_the_whatsapp_button() {
		$drawer = static function ( $css ) {
			preg_match( '/\.mmbb-drawer\{z-index:(\d+)\}/', $css, $found );
			return (int) $found[1];
		};
		$this->assertGreaterThan( Bestwebexpert::HEADER_Z, $drawer( Bestwebexpert::css( 10 ) ) );
		$this->assertGreaterThan( 5000, $drawer( Bestwebexpert::css( 5000 ) ) );
		$this->assertLessThan( Bestwebexpert::MENU_Z, $drawer( Bestwebexpert::css( 99999 ) ) );
	}
}
