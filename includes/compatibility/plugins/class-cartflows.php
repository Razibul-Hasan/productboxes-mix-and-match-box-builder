<?php
/**
 * CartFlows (cartflows) compatibility.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Compatibility\Plugins;

use MixMax\BoxBuilder\Compatibility\Box_Lines;
use MixMax\BoxBuilder\Compatibility\Integration;

defined( 'ABSPATH' ) || exit;

/**
 * A CartFlows checkout step (other than the store checkout) empties the cart and fills it with
 * the flow's own products when it loads. A shopper who built a box and went to such a checkout
 * lost the box, and CartFlows cannot add it back later because a box container is only added by
 * this plugin. When the cart holds a box, CartFlows keeps the cart as it is.
 */
final class Cartflows extends Integration {
	/**
	 * Whether CartFlows is active.
	 *
	 * @return bool
	 */
	public function is_active() {
		return defined( 'CARTFLOWS_VER' );
	}

	/** Add the hooks. */
	public function register() {
		add_filter( 'cartflows_skip_configure_cart', array( $this, 'keep_box' ), 20, 2 );
	}

	/**
	 * Keep a cart that holds a box.
	 *
	 * @param bool $skip        Whether CartFlows leaves the cart alone.
	 * @param int  $checkout_id Checkout step id.
	 * @return bool
	 */
	public function keep_box( $skip, $checkout_id = 0 ) {
		unset( $checkout_id );
		return $skip || Box_Lines::cart_has_box();
	}
}
