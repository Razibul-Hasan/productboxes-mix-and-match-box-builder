<?php
/**
 * Measures a theme's fixed header, for theme integrations.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility;

defined( 'ABSPATH' ) || exit;

/**
 * The box summary sticks near the top of the window. A theme header that is fixed while scrolling
 * would cover it, and few themes publish the header's height, so a small script measures it.
 */
final class Sticky_Header {
	/** CSS variable that holds the bottom edge of the fixed header. */
	const VARIABLE = '--mmbb-sticky-header';

	/**
	 * Rule that keeps every part of the box that sticks near the top of the window below the header:
	 * the summary, the photo of a set, the product page gallery and the gift note preview.
	 *
	 * @param string $body     Selector of the theme's body class.
	 * @param string $variable CSS variable that holds the height of the header.
	 * @return string
	 */
	public static function offset_rule( $body, $variable = self::VARIABLE ) {
		$root = $body . ' .mmbb-root ';
		return $root . '.mmbb-builder__aside,'
			. $root . '.mmbb-curated.is-split .mmbb-curated__stage,'
			. $root . '.mmbb-pdp__gallery,'
			. $root . '.mmbb-flow__preview{top:calc(var(--space-4) + var(' . $variable . ',0px))}';
	}

	/**
	 * Script that keeps the variable at the bottom edge of the theme's fixed header.
	 *
	 * @param string $selector CSS selector of the elements that can be the fixed header.
	 * @param bool   $sticky   Whether a `position: sticky` header counts too, for themes whose header
	 *                         sticks to the top instead of being fixed.
	 * @return string
	 */
	public static function script( $selector, $sticky = false ) {
		$skip = $sticky ? 'cs.position!=="fixed"&&cs.position!=="sticky"' : 'cs.position!=="fixed"';
		return '(function(){var d=document,root=d.documentElement,queued=0;'
			. 'function update(){queued=0;var max=0;'
			. 'd.querySelectorAll(' . wp_json_encode( $selector ) . ').forEach(function(el){'
			. 'var cs=getComputedStyle(el);if(' . $skip . '||cs.display==="none"||cs.visibility==="hidden"){return;}'
			// Full-width bars at the top only: not a side header, and not one that has slid away.
			. 'var r=el.getBoundingClientRect();if(r.width<window.innerWidth/2||r.top>64||r.bottom<=0||r.height>window.innerHeight/2){return;}'
			. 'max=Math.max(max,r.bottom);});'
			. 'root.style.setProperty("' . self::VARIABLE . '",Math.round(max)+"px");}'
			. 'function later(){if(!queued){queued=requestAnimationFrame(update);}}'
			. 'addEventListener("scroll",later,{passive:true});addEventListener("resize",later);d.addEventListener("transitionend",later);d.addEventListener("animationend",later);'
			. 'if(d.readyState==="loading"){d.addEventListener("DOMContentLoaded",update);}else{update();}})();';
	}
}
