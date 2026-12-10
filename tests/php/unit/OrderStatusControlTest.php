<?php
/**
 * Order Status Control: which boxes count as virtual when a paid order is completed.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Tests\Unit;

defined( 'ABSPATH' ) || exit;

use MixMax\BoxBuilder\Autoloader;
use MixMax\BoxBuilder\Compatibility\Plugins\Order_Status_Control;
use PHPUnit\Framework\TestCase;

require_once dirname( __DIR__, 3 ) . '/includes/class-autoloader.php';
Autoloader::register();

/** The cases that are decided from the box alone, without loading a product. */
final class OrderStatusControlTest extends TestCase {
	/**
	 * Boxes that always need shipping, or say nothing about what is in them.
	 *
	 * @return array<string, array>
	 */
	public static function shippable() {
		return array(
			'gift wrap'          => array(
				array(
					'gift'  => array( 'enabled' => true ),
					'items' => array( array( 'product_id' => 5 ) ),
				),
			),
			'no items'           => array( array( 'items' => array() ) ),
			'items missing'      => array( array() ),
			'item without an id' => array( array( 'items' => array( array( 'qty' => 1 ) ) ) ),
		);
	}

	/**
	 * Such a box is never treated as virtual, so the order stays on "Processing".
	 *
	 * @dataProvider shippable
	 * @param array $box Box data.
	 */
	public function test_box_is_not_virtual( $box ) {
		$method = new \ReflectionMethod( Order_Status_Control::class, 'is_virtual_box' );
		$method->setAccessible( true );
		$this->assertFalse( $method->invoke( null, $box ) );
	}

	/** A status other than "processing" is left to whoever set it. */
	public function test_other_statuses_are_left_alone() {
		$this->assertSame( 'completed', ( new Order_Status_Control() )->complete_virtual_boxes( 'completed', 1 ) );
		$this->assertSame( 'on-hold', ( new Order_Status_Control() )->complete_virtual_boxes( 'on-hold', 1 ) );
	}
}
