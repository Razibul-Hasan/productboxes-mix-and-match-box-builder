<?php
/**
 * Plugin integrations: the rules that decide which cart lines other plugins leave alone.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Tests\Unit;

defined( 'ABSPATH' ) || exit;

use MixMax\BoxBuilder\Autoloader;
use MixMax\BoxBuilder\Compatibility\Box_Lines;
use MixMax\BoxBuilder\Compatibility\Box_Pages;
use MixMax\BoxBuilder\Compatibility\Plugins\Advanced_Dynamic_Pricing;
use MixMax\BoxBuilder\Compatibility\Plugins\Funnelkit_Cart;
use MixMax\BoxBuilder\Compatibility\Plugins\Minmax_Quantity;
use MixMax\BoxBuilder\Compatibility\Plugins\Rest_Guards;
use MixMax\BoxBuilder\Compatibility\Plugins\Wholesale_Prices;
use MixMax\BoxBuilder\Compatibility\Plugins\Woo_Discount_Rules;
use MixMax\BoxBuilder\Compatibility\Plugins\Xootix_Side_Cart;
use PHPUnit\Framework\TestCase;

require_once dirname( __DIR__, 3 ) . '/includes/class-autoloader.php';
Autoloader::register();

/** Box lines are recognised, and each integration leaves them out the way it should. */
final class CompatibilityRulesTest extends TestCase {
	/** A single-line box. */
	const BOX = array(
		'quantity' => 1,
		'mmbb_box' => array( 'campaign_id' => 7 ),
	);

	/** An items-mode header. */
	const HEADER = array(
		'quantity' => 1,
		'mmbb_box' => array(
			'campaign_id' => 7,
			'mode'        => 'items',
		),
	);

	/** An item line of a box. */
	const CHILD = array(
		'quantity'    => 2,
		'mmbb_parent' => 'abc',
	);

	/** A line that is not a box. */
	const PLAIN = array( 'quantity' => 3 );

	/** Box lines, item lines and plain lines are told apart. */
	public function test_box_line_kinds() {
		$this->assertTrue( Box_Lines::is_box_line( self::BOX ) );
		$this->assertTrue( Box_Lines::is_box_line( self::CHILD ) );
		$this->assertFalse( Box_Lines::is_box_line( self::PLAIN ) );
		$this->assertFalse( Box_Lines::is_box_line( null ) );

		$this->assertTrue( Box_Lines::is_child( self::CHILD ) );
		$this->assertFalse( Box_Lines::is_child( self::BOX ) );
		$this->assertFalse( Box_Lines::is_child( array( 'mmbb_parent' => '' ) ) );
	}

	/** Item lines and items-mode headers have a fixed quantity; a single-line box does not. */
	public function test_locked_lines() {
		$this->assertTrue( Box_Lines::is_locked( self::CHILD ) );
		$this->assertTrue( Box_Lines::is_locked( self::HEADER ) );
		$this->assertFalse( Box_Lines::is_locked( self::BOX ) );
		$this->assertFalse( Box_Lines::is_locked( self::PLAIN ) );
	}

	/** Exclusion lists keep their shape: arrays stay arrays, comma strings stay strings. */
	public function test_add_to_list_keeps_the_shape() {
		$this->assertSame( array( 'a', 'b' ), Box_Pages::add_to_list( array( 'a' ), array( 'b', 'a' ) ) );
		$this->assertSame( array( 'b' ), Box_Pages::add_to_list( null, array( 'b' ) ) );
		$this->assertSame( 'a, b', Box_Pages::add_to_list( 'a, ,', array( 'b' ) ) );
		$this->assertSame( 'b', Box_Pages::add_to_list( '', array( 'b' ) ) );
	}

	/** Discount Rules and Wholesale Prices skip box lines and keep their answer for others. */
	public function test_pricing_plugins_skip_box_lines() {
		$wdr = new Woo_Discount_Rules();
		$this->assertFalse( $wdr->skip_box_line( true, self::BOX ) );
		$this->assertFalse( $wdr->skip_box_line( true, self::CHILD ) );
		$this->assertTrue( $wdr->skip_box_line( true, self::PLAIN ) );
		$this->assertFalse( $wdr->skip_box_line( false, self::PLAIN ) );

		$wwp = new Wholesale_Prices();
		$this->assertFalse( $wwp->skip_box_line( true, self::CHILD ) );
		$this->assertTrue( $wwp->skip_box_line( true, self::PLAIN ) );
	}

	/** Advanced Dynamic Pricing gets the immutable attribute on box lines only, once. */
	public function test_adp_marks_box_lines_immutable() {
		$adp  = new Advanced_Dynamic_Pricing();
		$once = $adp->mark( self::BOX );
		$this->assertSame( array( 'immutable' ), $once['adp']['attr'] );
		$this->assertSame( array( 'immutable' ), $adp->mark( $once )['adp']['attr'] );

		$kept = $adp->mark(
			self::CHILD + array(
				'adp' => array(
					'attr'  => array( 'free' ),
					'other' => 1,
				),
			)
		);
		$this->assertSame( array( 'free', 'immutable' ), $kept['adp']['attr'] );
		$this->assertSame( 1, $kept['adp']['other'] );

		$this->assertSame( self::PLAIN, $adp->mark( self::PLAIN ) );
	}

	/** Min/Max: box lines are skipped and keep their quantity in the Cart block. */
	public function test_minmax_leaves_box_lines_alone() {
		$mm = new Minmax_Quantity();
		$this->assertTrue( $mm->skip_box_line( false, self::BOX ) );
		$this->assertFalse( $mm->skip_box_line( false, self::PLAIN ) );

		$this->assertSame( 1, $mm->minimum( 5, null, self::BOX ) );
		$this->assertSame( 5, $mm->minimum( 5, null, self::PLAIN ) );
		$this->assertSame( 1, $mm->multiple_of( 4, null, self::CHILD ) );
		$this->assertSame( 2, $mm->maximum( 9, null, self::CHILD ) );
		$this->assertSame( 9, $mm->maximum( 9, null, self::BOX ) );
		$this->assertSame( 1, $mm->maximum( 0, null, self::BOX ) );
		$this->assertSame( 9, $mm->maximum( 9, null, null ) );
	}

	/** XootiX side cart: no quantity box on locked lines, no delete icon on item lines. */
	public function test_xootix_hides_controls_on_locked_lines() {
		$side = new Xootix_Side_Cart();
		$args = array(
			'updateQty' => true,
			'showPdel'  => true,
		);
		$this->assertSame(
			array(
				'updateQty' => false,
				'showPdel'  => false,
			),
			$side->product_args( $args, null, self::CHILD, 'k' )
		);
		$this->assertSame(
			array(
				'updateQty' => false,
				'showPdel'  => true,
			),
			$side->product_args( $args, null, self::HEADER, 'k' )
		);
		$this->assertSame( $args, $side->product_args( $args, null, self::BOX, 'k' ) );
	}

	/** FunnelKit: item lines are children; locked lines keep their quantity. */
	public function test_funnelkit_rules() {
		$fk = new Funnelkit_Cart();
		$this->assertTrue( $fk->is_child( false, self::CHILD ) );
		$this->assertFalse( $fk->is_child( false, self::BOX ) );
		$this->assertTrue( $fk->is_child( true, self::PLAIN ) );

		$this->assertFalse( $fk->keep_quantity( true, 'k', self::CHILD, 3 ) );
		$this->assertTrue( $fk->keep_quantity( true, 'k', self::CHILD, 2 ) );
		$this->assertTrue( $fk->keep_quantity( true, 'k', self::BOX, 3 ) );
		$this->assertFalse( $fk->keep_quantity( false, 'k', self::PLAIN, 3 ) );
	}

	/** All-In-One Security whitelist gains the plugin's namespace, whatever shape it had. */
	public function test_aios_whitelist() {
		$guards = new Rest_Guards();
		$this->assertSame( array( 'wc', 'mmbb' ), $guards->aios_allow( array( 'wc' ) ) );
		$this->assertSame( array( 'wc', 'oembed', 'mmbb' ), $guards->aios_allow( 'wc, oembed' ) );
		$this->assertSame( array( 'mmbb' ), $guards->aios_allow( array( 'mmbb' ) ) );
	}
}
