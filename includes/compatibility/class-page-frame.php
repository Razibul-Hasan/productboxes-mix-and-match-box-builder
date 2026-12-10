<?php
/**
 * Rules that fit the box's sticky parts into a theme's page, for theme integrations.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility;

defined( 'ABSPATH' ) || exit;

/**
 * On phones the box keeps its total and main button at the bottom of the window. Themes get in the
 * way in three ways: a wrapper with `overflow: hidden` stops anything inside it from sticking, a
 * floating button or menu lies on top of the bar, and a fixed menu takes the same place.
 */
final class Page_Frame {
	/** The bars the box keeps at the bottom of the window. As heavy as the heaviest one in `:is()`. */
	const BARS = ':is(.mmbb-builder__bar,.mmbb-curated.is-narrow .mmbb-curated__footer.is-sticky,.mmbb-quiz.is-narrow .mmbb-quiz__footer.is-sticky)';

	/**
	 * Rule that lets the box stick inside a wrapper with `overflow: hidden`. `clip` cuts off the same
	 * content without making the wrapper a scroll area, and `flow-root` keeps floats inside it.
	 *
	 * @param string $wrapper Selector of the theme's wrapper, starting with its body class.
	 * @param bool   $x_only  Whether the theme only hides what is too wide.
	 * @return string
	 */
	public static function scroll_rule( $wrapper, $x_only = false ) {
		return $wrapper . ( $x_only ? '{overflow-x:clip;overflow-y:visible;display:flow-root}' : '{overflow:clip;display:flow-root}' );
	}

	/**
	 * Rule for the bars at the bottom of the window.
	 *
	 * @param string $body  Selector of the theme's body class.
	 * @param string $style Declarations.
	 * @return string
	 */
	public static function bar_rule( $body, $style ) {
		return $body . ' .mmbb-root ' . self::BARS . '{' . $style . '}';
	}

	/**
	 * Rules that lift the bars, the messages and the phone drawer above a theme's floating parts.
	 *
	 * @param string $body  Selector of the theme's body class.
	 * @param int    $above Z-index of the theme's highest floating part.
	 * @return string
	 */
	public static function layer_rules( $body, $above ) {
		return self::bar_rule( $body, 'z-index:' . ( $above + 1 ) )
			. $body . ' .mmbb-root .mmbb-builder__toast{z-index:' . ( $above + 2 ) . '}'
			. $body . ' .mmbb-root .mmbb-drawer{z-index:' . ( $above + 3 ) . '}';
	}
}
