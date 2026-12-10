<?php
/**
 * Storefront template defaults and safe CSS custom properties.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Storefront;

use MixMax\BoxBuilder\Campaigns\Config;

defined( 'ABSPATH' ) || exit;

/** Resolve one design object into the variables shared by every template. */
final class Template_Styles {
	/** Template defaults that are intentionally independent of stored campaign data. */
	const DEFAULTS = array(
		'spotlight' => array( '#ff4f1f', '#ffffff', '#f3f4f6', '#111111', '#555b66', '#0a7a3b', 'bricolage-grotesque', 'bricolage-grotesque' ),
		'clean'     => array( '#111111', '#ffffff', '#f3f4f6', '#111111', '#5b6069', '#0a7a3b', 'inter-tight', 'inter-tight' ),
		'steps'     => array( '#5b3df5', '#f6f4ff', '#ffffff', '#1b1240', '#625a8a', '#0a7a3b', 'plus-jakarta-sans', 'plus-jakarta-sans' ),
		'gift'      => array( '#f2c14e', '#0f3d2e', '#f6efe3', '#f6efe3', '#c8d6cf', '#f2c14e', 'fraunces', 'dm-sans' ),
		'bold'      => array( '#2b4bff', '#f2f3f5', '#ffffff', '#0e0e10', '#5b6069', '#0a7a3b', 'bricolage-grotesque', 'bricolage-grotesque' ),
		'pastel'    => array( '#8b5cf6', '#fff8f3', '#f1e9ff', '#2d2433', '#6d6373', '#6d28d9', 'outfit', 'outfit' ),
		'editorial' => array( '#c2410c', '#f5f1ea', '#ffffff', '#1a1a1a', '#655f57', '#9a3412', 'fraunces', 'inter' ),
		'night'     => array( '#c8ff2e', '#0c0c10', '#18181d', '#f4f4f5', '#a1a1aa', '#c8ff2e', 'space-grotesk', 'space-grotesk' ),
		'split'     => array( '#ff6b4a', '#ffffff', '#fff0ec', '#111111', '#5b6069', '#c2410c', 'bricolage-grotesque', 'inter' ),
		'compact'   => array( '#e11d74', '#f4f4f2', '#ffffff', '#111111', '#666666', '#be185d', 'bricolage-grotesque', 'inter' ),
	);

	/** Local font slug to a safe CSS family stack. */
	const FONTS = array(
		'theme'               => 'inherit',
		'bricolage-grotesque' => '"Bricolage Grotesque",system-ui,sans-serif',
		'inter-tight'         => '"MMBB Inter Tight",system-ui,sans-serif',
		'plus-jakarta-sans'   => '"MMBB Plus Jakarta Sans",system-ui,sans-serif',
		'fraunces'            => '"MMBB Fraunces",Georgia,serif',
		'dm-sans'             => '"MMBB DM Sans",system-ui,sans-serif',
		'outfit'              => '"MMBB Outfit",system-ui,sans-serif',
		'inter'               => '"MMBB Inter",system-ui,sans-serif',
		'space-grotesk'       => '"MMBB Space Grotesk",system-ui,sans-serif',
		'figtree'             => 'Figtree,system-ui,sans-serif',
		'system'              => 'system-ui,-apple-system,"Segoe UI",sans-serif',
	);

	/**
	 * Merge template defaults with the sanitized merchant settings.
	 *
	 * @param array $design Public campaign design.
	 * @return array { template: string, vars: array }.
	 */
	public static function resolve( array $design ) {
		$template = isset( self::DEFAULTS[ $design['template'] ] ) ? $design['template'] : 'spotlight';
		$defaults = self::DEFAULTS[ $template ];
		$colors   = isset( $design['colors'] ) && is_array( $design['colors'] ) ? $design['colors'] : array();
		$type     = isset( $design['typography'] ) && is_array( $design['typography'] ) ? $design['typography'] : array();
		$buttons  = isset( $design['buttons'] ) && is_array( $design['buttons'] ) ? $design['buttons'] : array();
		$cards    = isset( $design['cards'] ) && is_array( $design['cards'] ) ? $design['cards'] : array();
		$spacing  = isset( $design['spacing'] ) && is_array( $design['spacing'] ) ? $design['spacing'] : array();

		$accent = self::value( $colors, 'accent', $defaults[0] );
		$button = self::value( $colors, 'button_text', self::ink( $accent ) );
		// Text drawn on the accent (counts, the top discount step) has to be readable on it.
		$button     = self::readable( $button, $accent, 3, $accent );
		$background = self::value( $colors, 'background', $defaults[1] );
		$surface    = self::value( $colors, 'surface', $defaults[2] );
		$text       = self::value( $colors, 'text', $defaults[3] );
		$muted      = self::value( $colors, 'muted', $defaults[4] );
		$savings    = self::value( $colors, 'savings', $defaults[5] );
		$head_font  = self::font( self::value( $type, 'heading_font', $defaults[6] ), $defaults[6] );
		$body_font  = self::font( self::value( $type, 'body_font', $defaults[7] ), $defaults[7] );
		$head_slug  = self::font_slug( self::value( $type, 'heading_font', $defaults[6] ), $defaults[6] );
		$body_slug  = self::font_slug( self::value( $type, 'body_font', $defaults[7] ), $defaults[7] );
		// Stored and template colours are resolved one key at a time, so a saved page colour can
		// meet a template text colour that cannot be read on it. Keep every pairing legible.
		$text       = self::readable( $text, $background, 4.5, $background );
		$muted      = self::readable( $muted, $background, 3, $background, $text );
		$on_surface = self::readable( $text, $surface, 4.5, $surface );
		$on_muted   = self::readable( $muted, $surface, 3, $surface, $on_surface );
		$btn_size   = self::value( $buttons, 'size', 'm' );
		$btn_height = array(
			's' => '40px',
			'm' => '46px',
			'l' => '54px',
		);
		$shadow     = array(
			'none'   => 'none',
			'soft'   => '0 8px 24px -12px rgb(0 0 0 / 25%)',
			'strong' => '0 18px 40px -14px rgb(0 0 0 / 40%)',
		);
		$ratio      = str_replace( '/', ' / ', self::value( $cards, 'image_ratio', '1/1' ) );
		$padding    = isset( $spacing['padding'] ) && is_array( $spacing['padding'] ) ? $spacing['padding'] : array();

		$vars = array(
			'--mmbb-accent'           => $accent,
			'--mmbb-button-text'      => $button,
			'--mmbb-bg'               => $background,
			'--mmbb-surface'          => $surface,
			'--mmbb-text'             => $text,
			'--mmbb-muted'            => $muted,
			'--mmbb-on-surface'       => $on_surface,
			'--on-ink'                => self::on_text( $text ),
			'--mmbb-on-surface-muted' => $on_muted,
			'--mmbb-savings'          => $savings,
			'--mmbb-font-heading'     => $head_font,
			'--mmbb-font-body'        => $body_font,
			'--mmbb-heading-size'     => (int) self::value( $type, 'heading_size', 68 ) . 'px',
			'--mmbb-heading-weight'   => (int) self::value( $type, 'heading_weight', 800 ),
			'--mmbb-btn-radius'       => (int) self::value( $buttons, 'radius', 22 ) . 'px',
			'--mmbb-btn-height'       => isset( $btn_height[ $btn_size ] ) ? $btn_height[ $btn_size ] : $btn_height['m'],
			'--mmbb-card-radius'      => (int) self::value( $cards, 'radius', 18 ) . 'px',
			'--mmbb-card-shadow'      => isset( $shadow[ self::value( $cards, 'shadow', 'none' ) ] ) ? $shadow[ self::value( $cards, 'shadow', 'none' ) ] : 'none',
			'--mmbb-cols'             => (int) self::value( $cards, 'columns', 3 ),
			'--mmbb-ratio'            => $ratio,
			'--mmbb-fit'              => self::value( $cards, 'image_fit', 'cover' ),
			'--mmbb-pad-top'          => self::value( $padding, 'top', '56px' ),
			'--mmbb-pad-right'        => self::value( $padding, 'right', '64px' ),
			'--mmbb-pad-bottom'       => self::value( $padding, 'bottom', '56px' ),
			'--mmbb-pad-left'         => self::value( $padding, 'left', '64px' ),
			'--max'                   => $accent,
			'--on-max'                => $button,
			'--canvas'                => $background,
			'--surface'               => $surface,
			'--ink'                   => $text,
			'--ink-muted'             => $muted,
			// Savings text sits on the card. Gift's gold could not be read on its cream card.
			'--max-strong'            => Colors::as_text( $savings, $surface ),
			'--font-display'          => $head_font,
			'--font-sans'             => $body_font,
		);
		$vars = array_merge( $vars, self::dark_surface_vars( $surface, $on_surface, $accent ) );

		return array(
			'template' => $template,
			'vars'     => $vars,
			'fonts'    => array_values( array_unique( array_filter( array( $head_slug, $body_slug ) ) ) ),
		);
	}

	/**
	 * The variables for a box that sits inside a product page: one small card in the template's
	 * colours, with no canvas around it. A background the merchant picked colours the card.
	 *
	 * @param array $vars   Variables from resolve().
	 * @param array $design Public campaign design.
	 * @return array
	 */
	public static function inline_vars( array $vars, array $design ) {
		// Compact is a white card on a tinted page; without the page, the card's colour is the look.
		$on_surface = 'compact' === $design['template'] && '' === (string) $design['colors']['background'];
		$card       = $on_surface ? $vars['--mmbb-surface'] : $vars['--mmbb-bg'];

		$vars['--mmbb-canvas'] = 'transparent';
		// Keeps the card off the Add to cart button in themes that leave no space around the form.
		$vars['--mmbb-inline-gap']     = '16px';
		$vars['--mmbb-inline-bg']      = $card;
		$vars['--mmbb-inline-ink']     = $on_surface ? $vars['--mmbb-on-surface'] : $vars['--mmbb-text'];
		$vars['--mmbb-inline-muted']   = $on_surface ? $vars['--mmbb-on-surface-muted'] : $vars['--mmbb-muted'];
		$vars['--mmbb-inline-savings'] = Colors::as_text( $vars['--mmbb-savings'], $card );

		// Padding belongs to the card here. The default is made for a full page, so only a changed side counts.
		$defaults = Config::defaults();
		foreach ( $defaults['design']['spacing']['padding'] as $side => $default ) {
			$vars[ '--mmbb-pad-' . $side ] = '0px';
			if ( $default !== $design['spacing']['padding'][ $side ] ) {
				$vars[ '--mmbb-inline-' . $side ] = $design['spacing']['padding'][ $side ];
			}
		}
		return $vars;
	}

	/**
	 * Local @font-face rules for only the families this instance uses.
	 *
	 * @param string[] $slugs Bundled font slugs.
	 * @return string
	 */
	public static function font_css( array $slugs ) {
		$files = array(
			'inter-tight'       => array( 'MMBB Inter Tight', 'inter-tight-latin-wght-normal.woff2', '100 900' ),
			'plus-jakarta-sans' => array( 'MMBB Plus Jakarta Sans', 'plus-jakarta-sans-latin-wght-normal.woff2', '200 800' ),
			'fraunces'          => array( 'MMBB Fraunces', 'fraunces-latin-wght-normal.woff2', '100 900' ),
			'dm-sans'           => array( 'MMBB DM Sans', 'dm-sans-latin-wght-normal.woff2', '100 1000' ),
			'outfit'            => array( 'MMBB Outfit', 'outfit-latin-wght-normal.woff2', '100 900' ),
			'inter'             => array( 'MMBB Inter', 'inter-latin-wght-normal.woff2', '100 900' ),
			'space-grotesk'     => array( 'MMBB Space Grotesk', 'space-grotesk-latin-wght-normal.woff2', '300 700' ),
		);
		$css   = '';
		foreach ( array_unique( $slugs ) as $slug ) {
			if ( ! isset( $files[ $slug ] ) ) {
				continue;
			}
			$font = $files[ $slug ];
			$css .= '@font-face{font-family:"' . $font[0] . '";src:url("' . esc_url( MMBB_URL . 'assets/fonts/' . $font[1] ) . '") format("woff2");font-style:normal;font-weight:' . $font[2] . ';font-display:swap}';
		}
		return $css;
	}

	/**
	 * A safe instance-scoped rule for wp_add_inline_style().
	 *
	 * @param int   $instance Rendered builder number.
	 * @param array $vars     Resolved CSS variables.
	 * @return string
	 */
	public static function rule( $instance, array $vars ) {
		$style = safecss_filter_attr( Colors::style( $vars ) );
		return '.mmbb-box-' . max( 0, (int) $instance ) . '{' . $style . '}';
	}

	/**
	 * A colour that reads on a background, or a readable replacement.
	 *
	 * @param string $color      Wanted #rrggbb colour.
	 * @param string $background #rrggbb it sits on.
	 * @param float  $minimum    Lowest acceptable contrast ratio.
	 * @param string $base       #rrggbb the replacement is derived from.
	 * @param string $strong     Reading colour to soften for muted text, or ''.
	 * @return string
	 */
	private static function readable( $color, $background, $minimum, $base, $strong = '' ) {
		$hex  = Colors::normalize_hex( $color );
		$back = Colors::normalize_hex( $background );
		if ( '' === $hex || '' === $back || Colors::contrast( $hex, $back ) >= $minimum ) {
			return $color;
		}
		$ink = Colors::ink_on( $back, '#111111', '#ffffff' );
		return '' === $strong ? $ink : Colors::mix( Colors::normalize_hex( $strong ), Colors::normalize_hex( $base ), 0.72 );
	}

	/**
	 * Secondary surface tokens for a dark card colour.
	 *
	 * The base tokens (hover rows, sunken wells, hairlines, brand badges) are light. A dark
	 * template or a dark merchant surface would otherwise show near-white rows under light
	 * text, so they are derived from the card and its text instead. Light surfaces keep the
	 * base tokens unchanged.
	 *
	 * @param string $surface    Card colour.
	 * @param string $on_surface Text colour on the card.
	 * @param string $accent     Accent colour.
	 * @return array<string, string>
	 */
	private static function dark_surface_vars( $surface, $on_surface, $accent ) {
		$card = Colors::normalize_hex( $surface );
		$ink  = Colors::normalize_hex( $on_surface );
		if ( '' === $card || '' === $ink || '#ffffff' !== Colors::ink_on( $card, '#111111', '#ffffff' ) ) {
			return array();
		}
		$vars = array(
			'--surface-sunken' => Colors::mix( $ink, $card, 0.06 ),
			'--surface-hover'  => Colors::mix( $ink, $card, 0.08 ),
			'--surface-strong' => Colors::mix( $ink, $card, 0.1 ),
			'--line'           => Colors::mix( $ink, $card, 0.14 ),
			'--line-strong'    => Colors::mix( $ink, $card, 0.45 ),
			'--ink-subtle'     => Colors::mix( $ink, $card, 0.62 ),
		);
		$hex  = Colors::normalize_hex( $accent );
		if ( '' !== $hex ) {
			$vars['--max-soft'] = Colors::mix( $hex, $card, 0.22 );
		}
		return $vars;
	}

	/**
	 * Return a non-empty setting or its fallback.
	 *
	 * @param array  $source   Settings object.
	 * @param string $key      Setting key.
	 * @param mixed  $fallback Template fallback.
	 * @return mixed
	 */
	private static function value( array $source, $key, $fallback ) {
		return isset( $source[ $key ] ) && '' !== $source[ $key ] ? $source[ $key ] : $fallback;
	}

	/**
	 * Resolve a bundled font slug or a safe theme preset reference.
	 *
	 * @param string $value    Stored font value.
	 * @param string $fallback Template font slug.
	 * @return string
	 */
	private static function font( $value, $fallback ) {
		if ( isset( self::FONTS[ $value ] ) ) {
			return self::FONTS[ $value ];
		}
		if ( preg_match( '/^var\(--wp--preset--font-family--[a-z0-9-]+\)$/', (string) $value ) ) {
			return $value;
		}
		return self::FONTS[ $fallback ];
	}

	/**
	 * The local slug to enqueue, or an empty string for theme/system fonts.
	 *
	 * @param string $value    Stored font value.
	 * @param string $fallback Template font slug.
	 * @return string
	 */
	private static function font_slug( $value, $fallback ) {
		$slug = isset( self::FONTS[ $value ] ) && '' !== $value ? $value : $fallback;
		return in_array( $slug, array( 'theme', 'system', 'bricolage-grotesque', 'figtree' ), true ) ? '' : $slug;
	}

	/**
	 * Dark or light text that reads on the page text colour, for things filled with it
	 * such as the "Max deal" sticker.
	 *
	 * @param string $text Page text colour.
	 * @return string
	 */
	private static function on_text( $text ) {
		$hex = Colors::normalize_hex( $text );
		return '' === $hex ? '#ffffff' : Colors::ink_on( $hex, '#141414', '#ffffff' );
	}

	/**
	 * Choose dark or light button text for a hex accent.
	 *
	 * @param string $accent Accent colour.
	 * @return string
	 */
	private static function ink( $accent ) {
		$hex = Colors::normalize_hex( $accent );
		if ( '' === $hex ) {
			return '#ffffff';
		}
		$r = hexdec( substr( $hex, 1, 2 ) );
		$g = hexdec( substr( $hex, 3, 2 ) );
		$b = hexdec( substr( $hex, 5, 2 ) );
		return ( 0.299 * $r + 0.587 * $g + 0.114 * $b ) > 160 ? '#141414' : '#ffffff';
	}
}
