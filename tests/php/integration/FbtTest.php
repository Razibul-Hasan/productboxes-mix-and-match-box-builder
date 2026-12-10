<?php
/**
 * Frequently bought together: the product page block, its index, suggestions and the cart rules.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Tests\Integration;

defined( 'ABSPATH' ) || exit;

use MixMax\BoxBuilder\Campaigns\Campaign_Repository;
use MixMax\BoxBuilder\Campaigns\Fbt_Index;
use MixMax\BoxBuilder\Cart\Cart_Lines;
use MixMax\BoxBuilder\Cart\Fbt_Suggestions;
use MixMax\BoxBuilder\Settings\Settings;
use MixMax\BoxBuilder\Storefront\Colors;
use MixMax\BoxBuilder\Storefront\Payload;
use MixMax\BoxBuilder\Storefront\Product_Page;
use MixMax\BoxBuilder\Storefront\Template_Styles;

/** The page hook, the index, the suggestions and add to cart for an fbt campaign. */
class FbtTest extends \WP_UnitTestCase {
	/**
	 * Campaign storage.
	 *
	 * @var Campaign_Repository
	 */
	private $repo;

	/**
	 * Products: 1 is the product page's item, 2 to 4 are for sale next to it, 5 is not related to anything.
	 *
	 * @var \WC_Product[]
	 */
	private $products = array();

	/**
	 * The live fbt campaign.
	 *
	 * @var array
	 */
	private $campaign;

	/** A live manual fbt campaign on product 1, and an empty cart. */
	public function set_up() {
		parent::set_up();
		\MixMax\BoxBuilder\Installer::install();
		update_option( Settings::OPTION, Settings::defaults() );
		if ( ! WC()->cart instanceof \WC_Cart ) {
			wc_load_cart();
		}
		WC()->cart->empty_cart();

		add_filter( 'wp_doing_ajax', '__return_true' );
		add_filter(
			'wp_die_ajax_handler',
			static function () {
				return static function ( $message = '' ) {
					throw new \WPDieException( esc_html( (string) $message ) );
				};
			}
		);

		$this->repo = new Campaign_Repository();
		for ( $i = 1; $i <= 5; $i++ ) {
			$this->products[ $i ] = $this->simple( 'Item ' . $i );
		}

		$campaign = $this->repo->create_from_template( 'blank', 'Pairs well', 'fbt' );
		$this->repo->save(
			$campaign['id'],
			array(
				'fbt' => array(
					'anchors' => array( $this->products[1]->get_id() ),
					'source'  => 'manual',
					'ids'     => array( $this->products[2]->get_id(), $this->products[3]->get_id(), $this->products[4]->get_id() ),
					'max'     => 2,
				),
			)
		);
		$this->campaign = $this->repo->publish( $campaign['id'] );
	}

	/** Reset what a test changed. */
	public function tear_down() {
		$_POST    = array();
		$_REQUEST = array();
		unset( $GLOBALS['product'] );
		if ( WC()->cart instanceof \WC_Cart ) {
			WC()->cart->empty_cart();
		}
		parent::tear_down();
	}

	/**
	 * A stocked simple product at 10.00.
	 *
	 * @param string $name Name.
	 * @return \WC_Product_Simple
	 */
	private function simple( $name ) {
		$product = new \WC_Product_Simple();
		$product->set_name( $name );
		$product->set_regular_price( '10.00' );
		$product->set_manage_stock( true );
		$product->set_stock_quantity( 20 );
		$product->set_status( 'publish' );
		$product->save();
		return $product;
	}

	/**
	 * Show a product page and print the hook's output.
	 *
	 * @param \WC_Product $product  The page's product.
	 * @param string      $position before or after the Add to cart form.
	 * @return string
	 */
	private function page( \WC_Product $product, $position = 'after' ) {
		$this->go_to( get_permalink( $product->get_id() ) );
		$GLOBALS['product'] = $product;
		$hook               = new Product_Page();
		ob_start();
		if ( 'before' === $position ) {
			$hook->before_form();
		} else {
			$hook->after_form();
		}
		return (string) ob_get_clean();
	}

	/**
	 * Call the add-to-cart endpoint and return its decoded JSON.
	 *
	 * @param array $overrides Request fields to change. A `null` removes the field.
	 * @return array
	 */
	private function add( array $overrides = array() ) {
		$request  = array_merge(
			array(
				'nonce'       => wp_create_nonce( 'mmbb_add_box' ),
				'campaign_id' => $this->campaign['id'],
				'anchor'      => $this->products[1]->get_id(),
				'items'       => $this->picks( array( 1, 2, 3 ) ),
			),
			$overrides
		);
		$_POST    = array_filter(
			$request,
			static function ( $value ) {
				return null !== $value;
			}
		);
		$_REQUEST = $_POST; // phpcs:ignore WordPress.Security.NonceVerification.Missing -- Test request; the handler under test verifies the nonce.

		ob_start();
		try {
			do_action( 'wc_ajax_mmbb_add_box' );
		} catch ( \WPDieException $e ) {
			unset( $e );
		}
		$decoded = json_decode( (string) ob_get_clean(), true );
		return is_array( $decoded ) ? $decoded : array();
	}

	/**
	 * One pick of each given product.
	 *
	 * @param int[] $which Product numbers.
	 * @return array[]
	 */
	private function picks( array $which ) {
		$picks = array();
		foreach ( $which as $i ) {
			$picks[] = array(
				'product_id' => $this->products[ $i ]->get_id(),
				'qty'        => 1,
			);
		}
		return $picks;
	}

	/**
	 * The first box line in the cart.
	 *
	 * @return array|null
	 */
	private function box_line() {
		foreach ( WC()->cart->get_cart() as $key => $line ) {
			if ( isset( $line['mmbb_box'] ) ) {
				$line['key'] = $key;
				return $line;
			}
		}
		return null;
	}

	/** The box prints on its product page only. */
	public function test_it_renders_on_an_anchor_page_only() {
		$this->assertStringContainsString( 'mmbb-builder', $this->page( $this->products[1] ) );
		$this->assertSame( '', $this->page( $this->products[2] ), 'A product that is not one of the pages.' );
		$this->assertSame( '', $this->page( $this->products[5] ) );
	}

	/** The box prints once, at the position the campaign asks for. */
	public function test_it_follows_the_position() {
		$this->assertSame( '', $this->page( $this->products[1], 'before' ) );
		$this->repo->save( $this->campaign['id'], array( 'fbt' => array( 'position' => 'before' ) ) );
		$this->assertSame( '', $this->page( $this->products[1], 'after' ) );
		$this->assertStringContainsString( 'mmbb-builder', $this->page( $this->products[1], 'before' ) );
	}

	/** Related products and other loops that run the hook for another product print nothing. */
	public function test_it_ignores_other_products_in_the_loop() {
		$this->go_to( get_permalink( $this->products[1]->get_id() ) );
		$GLOBALS['product'] = $this->products[2];
		ob_start();
		( new Product_Page() )->after_form();
		$this->assertSame( '', (string) ob_get_clean() );
	}

	/** A variable product never shows the box, even when it was picked as a page. */
	public function test_it_skips_a_variable_product() {
		$variable = new \WC_Product_Variable();
		$variable->set_name( 'Candle' );
		$variable->set_status( 'publish' );
		$variable->save();
		$variation = new \WC_Product_Variation();
		$variation->set_parent_id( $variable->get_id() );
		$variation->set_regular_price( '12' );
		$variation->save();
		$this->repo->save( $this->campaign['id'], array( 'fbt' => array( 'anchors' => array( $variable->get_id() ) ) ) );

		$this->assertSame( '', $this->page( wc_get_product( $variable->get_id() ) ) );
	}

	/** With nothing to suggest, or a sold-out page item, nothing shows. */
	public function test_it_shows_nothing_without_suggestions_or_stock() {
		$this->repo->save( $this->campaign['id'], array( 'fbt' => array( 'ids' => array( $this->products[1]->get_id() ) ) ) );
		$this->assertSame( '', $this->page( $this->products[1] ), 'Only the page item itself is listed.' );

		$this->repo->save( $this->campaign['id'], array( 'fbt' => array( 'ids' => array( $this->products[2]->get_id() ) ) ) );
		$this->assertStringContainsString( 'mmbb-builder', $this->page( $this->products[1] ) );

		$this->products[2]->set_stock_quantity( 0 );
		$this->products[2]->set_stock_status( 'outofstock' );
		$this->products[2]->save();
		$this->assertSame( '', $this->page( $this->products[1] ), 'The only suggestion is sold out.' );
	}

	/** The index follows publish, unpublish, pause and trash. */
	public function test_the_index_follows_the_campaign() {
		$anchor = $this->products[1]->get_id();
		$this->assertSame( (int) $this->campaign['id'], Fbt_Index::campaign_for( $anchor ) );
		$this->assertSame( array( $anchor => (int) $this->campaign['id'] ), get_option( Fbt_Index::OPTION ) );

		$this->repo->unpublish( $this->campaign['id'] );
		$this->assertSame( 0, Fbt_Index::campaign_for( $anchor ) );
		$this->assertSame( '', $this->page( $this->products[1] ) );

		$this->repo->publish( $this->campaign['id'] );
		$this->assertSame( (int) $this->campaign['id'], Fbt_Index::campaign_for( $anchor ) );

		$this->repo->pause( $this->campaign['id'] );
		$this->assertSame( 0, Fbt_Index::campaign_for( $anchor ) );
		$this->repo->resume( $this->campaign['id'] );
		$this->assertSame( (int) $this->campaign['id'], Fbt_Index::campaign_for( $anchor ) );

		$this->repo->delete( $this->campaign['id'] );
		$this->assertSame( 0, Fbt_Index::campaign_for( $anchor ) );
	}

	/** Changing the pages in a save moves the index, and the newest of two campaigns wins. */
	public function test_the_index_follows_the_pages_and_the_newest_wins() {
		$other = $this->products[5]->get_id();
		$this->repo->save( $this->campaign['id'], array( 'fbt' => array( 'anchors' => array( $this->products[1]->get_id(), $other ) ) ) );
		$this->assertSame( (int) $this->campaign['id'], Fbt_Index::campaign_for( $other ) );

		$second = $this->repo->create_from_template( 'blank', 'Second', 'fbt' );
		$this->repo->save(
			$second['id'],
			array(
				'fbt' => array(
					'anchors' => array( $other ),
					'source'  => 'manual',
					'ids'     => array( $this->products[2]->get_id() ),
				),
			)
		);
		$this->repo->publish( $second['id'] );
		$this->assertSame( (int) $second['id'], Fbt_Index::campaign_for( $other ) );
		$this->assertSame( (int) $this->campaign['id'], Fbt_Index::campaign_for( $this->products[1]->get_id() ) );
	}

	/** Manual suggestions keep the list's order, skip the page item, and stop at max. */
	public function test_manual_suggestions() {
		$config = $this->repo->find( $this->campaign['id'] )['config'];
		$ids    = array_map( 'intval', array( $this->products[2]->get_id(), $this->products[3]->get_id() ) );
		$this->assertSame( $ids, Fbt_Suggestions::suggestions( $config, $this->products[1]->get_id() ) );

		$config['fbt']['ids'] = array( $this->products[1]->get_id(), $this->products[4]->get_id(), $this->products[3]->get_id(), $this->products[4]->get_id() );
		$this->assertSame(
			array( $this->products[4]->get_id(), $this->products[3]->get_id() ),
			Fbt_Suggestions::suggestions( $config, $this->products[1]->get_id() )
		);
	}

	/** Auto mode: cross-sells, then upsells, then the same category; the pool is wider than the list. */
	public function test_auto_suggestions_and_pool() {
		$cat = wp_insert_term( 'Pairs', 'product_cat' );
		$this->assertNotWPError( $cat );
		foreach ( array( 1, 3, 4 ) as $i ) {
			wp_set_object_terms( $this->products[ $i ]->get_id(), array( (int) $cat['term_id'] ), 'product_cat' );
		}
		$this->products[1]->set_cross_sell_ids( array( $this->products[2]->get_id() ) );
		$this->products[1]->set_upsell_ids( array( $this->products[5]->get_id() ) );
		$this->products[1]->save();
		$this->repo->save( $this->campaign['id'], array( 'fbt' => array( 'source' => 'auto' ) ) );
		$config = $this->repo->find( $this->campaign['id'] )['config'];
		$anchor = $this->products[1]->get_id();

		$config['fbt']['max'] = 3;
		$this->assertSame(
			array( $this->products[2]->get_id(), $this->products[5]->get_id() ),
			array_slice( Fbt_Suggestions::suggestions( $config, $anchor ), 0, 2 ),
			'Cross-sells come first, then upsells.'
		);
		$this->assertCount( 3, Fbt_Suggestions::suggestions( $config, $anchor ) );

		$config['fbt']['max'] = 2;
		$this->assertCount( 2, Fbt_Suggestions::suggestions( $config, $anchor ) );
		foreach ( array( 2, 3, 4, 5 ) as $i ) {
			$this->assertTrue( Fbt_Suggestions::pool_contains( $config, $anchor, $this->products[ $i ]->get_id() ), 'Product ' . $i . ' is in the pool even when it is not listed.' );
		}
		$this->assertFalse( Fbt_Suggestions::pool_contains( $config, $anchor, $anchor ) );
	}

	/** Auto mode takes any pool product the page lists or the category holds, and nothing else. */
	public function test_auto_pool_decides_what_the_cart_accepts() {
		$cat = wp_insert_term( 'Same shelf', 'product_cat' );
		foreach ( array( 1, 4 ) as $i ) {
			wp_set_object_terms( $this->products[ $i ]->get_id(), array( (int) $cat['term_id'] ), 'product_cat' );
		}
		$this->products[1]->set_cross_sell_ids( array( $this->products[2]->get_id() ) );
		$this->products[1]->save();
		$this->repo->save( $this->campaign['id'], array( 'fbt' => array( 'source' => 'auto' ) ) );

		$this->assertTrue( $this->add( array( 'items' => $this->picks( array( 1, 2, 4 ) ) ) )['success'] );
		WC()->cart->empty_cart();

		$result = $this->add( array( 'items' => $this->picks( array( 1, 2, 5 ) ) ) );
		$this->assertFalse( $result['success'] );
		$this->assertSame( 'foreign_product', $result['data']['code'] );
	}

	/** The payload lists the page item first, then the suggestions, and keeps each page's list apart. */
	public function test_the_payload_is_per_page() {
		$campaign = $this->repo->find( $this->campaign['id'] );
		$payload  = Payload::build( $campaign, array( 'anchor' => $this->products[1]->get_id() ) );

		$this->assertSame(
			array( $this->products[1]->get_id(), $this->products[2]->get_id(), $this->products[3]->get_id() ),
			array_column( $payload['products'], 'id' )
		);
		$this->assertNotEmpty( $payload['products'][0]['url'] );
		$this->assertSame(
			array(
				'anchor' => $this->products[1]->get_id(),
				'max'    => 2,
				'title'  => '',
			),
			$payload['config']['fbt']
		);
		$this->assertArrayHasKey( 'box', $payload['config'] );

		$this->repo->save( $this->campaign['id'], array( 'fbt' => array( 'anchors' => array( $this->products[1]->get_id(), $this->products[5]->get_id() ) ) ) );
		$campaign = $this->repo->find( $this->campaign['id'] );
		$other    = Payload::build( $campaign, array( 'anchor' => $this->products[5]->get_id() ) );
		$this->assertSame( $this->products[5]->get_id(), $other['products'][0]['id'], 'Another page does not get the first page\'s cached list.' );
		$again = Payload::build( $campaign, array( 'anchor' => $this->products[1]->get_id() ) );
		$this->assertSame( $this->products[1]->get_id(), $again['products'][0]['id'] );
	}

	/** Every template is one card in its own colours, with no canvas around it and readable text. */
	public function test_each_template_is_a_readable_card() {
		$vars = function ( array $design ) {
			$this->repo->save( $this->campaign['id'], array( 'design' => $design ) );
			return (array) Payload::build( $this->repo->find( $this->campaign['id'] ), array( 'anchor' => $this->products[1]->get_id() ) )['styleVars'];
		};

		foreach ( array_keys( Template_Styles::DEFAULTS ) as $template ) {
			$card = $vars( array( 'template' => $template ) );
			$this->assertSame( 'transparent', $card['--mmbb-canvas'], $template );
			$this->assertSame( '0px', $card['--mmbb-pad-left'], $template );
			$this->assertArrayNotHasKey( '--mmbb-inline-left', $card, $template . ' keeps the card\'s own padding.' );
			$this->assertGreaterThanOrEqual( 4.5, Colors::contrast( $card['--mmbb-inline-ink'], $card['--mmbb-inline-bg'] ), $template . ' text' );
			$this->assertGreaterThanOrEqual( 4.5, Colors::contrast( $card['--mmbb-inline-savings'], $card['--mmbb-inline-bg'] ), $template . ' savings' );
			$this->assertGreaterThanOrEqual( 3, Colors::contrast( $card['--mmbb-inline-muted'], $card['--mmbb-inline-bg'] ), $template . ' muted' );
		}

		$this->assertSame( '#ffffff', $vars( array( 'template' => 'compact' ) )['--mmbb-inline-bg'] );
		$this->assertSame( '#0c0c10', $vars( array( 'template' => 'night' ) )['--mmbb-inline-bg'] );

		$picked = $vars(
			array(
				'template' => 'compact',
				'colors'   => array( 'background' => '#ffeecc' ),
				'spacing'  => array( 'padding' => array( 'top' => '10px' ) ),
			)
		);
		$this->assertSame( '#ffeecc', $picked['--mmbb-inline-bg'], 'A picked background colours the card.' );
		$this->assertSame( '10px', $picked['--mmbb-inline-top'], 'Padding the merchant set goes on the card.' );
		$this->assertStringContainsString( '--mmbb-canvas:transparent', str_replace( ' ', '', Template_Styles::rule( 1, $picked ) ) );
	}

	/**
	 * With no product pages picked yet, the editor's preview borrows a real product, never a
	 * box's container product, however many of those are newer.
	 */
	public function test_the_preview_skips_container_products() {
		$config                   = Campaign_Repository::defaults();
		$config['type']           = 'fbt';
		$config['fbt']['anchors'] = array();
		foreach ( range( 1, 6 ) as $n ) {
			update_post_meta( $this->simple( 'Box container ' . $n )->get_id(), '_mmbb_campaign_id', 9000 + $n );
		}

		$anchor = Payload::fbt_anchor( $config, array(), true );
		$this->assertGreaterThan( 0, $anchor );
		$this->assertSame( '', get_post_meta( $anchor, '_mmbb_campaign_id', true ) );
		$this->assertSame( 0, Payload::fbt_anchor( $config, array(), false ), 'Shoppers never get a borrowed product.' );
	}

	/** The page item and its suggestions are added as one box, at the tier price. */
	public function test_a_box_is_added_with_its_anchor() {
		$result = $this->add();
		$this->assertTrue( $result['success'] );

		$line = $this->box_line();
		$this->assertSame( $this->products[1]->get_id(), $line['mmbb_box']['anchor'] );
		$this->assertSame( 3, $line['mmbb_box']['quote']['count'] );
		WC()->cart->calculate_totals();
		// 3 items at 10.00, 10% off.
		$this->assertEqualsWithDelta( 27.0, (float) WC()->cart->get_cart_contents_total(), 0.001 );
		$this->assertNotNull( $this->box_line(), 'The box survives a reprice.' );
	}

	/** A box with only the page item is sold at full price. */
	public function test_the_page_item_alone_is_valid() {
		$this->assertTrue( $this->add( array( 'items' => $this->picks( array( 1 ) ) ) )['success'] );
		WC()->cart->calculate_totals();
		$this->assertEqualsWithDelta( 10.0, (float) WC()->cart->get_cart_contents_total(), 0.001 );
	}

	/** A product the campaign does not suggest is refused. */
	public function test_a_foreign_item_is_rejected() {
		$result = $this->add( array( 'items' => $this->picks( array( 1, 2, 5 ) ) ) );
		$this->assertFalse( $result['success'] );
		$this->assertSame( 'foreign_product', $result['data']['code'] );
		$this->assertCount( 0, WC()->cart->get_cart() );
	}

	/** The page item has to be in the box, and the box has to name one of the campaign's pages. */
	public function test_the_anchor_is_required() {
		foreach (
			array(
				'no anchor sent'       => array( 'anchor' => null ),
				'item left out'        => array( 'items' => $this->picks( array( 2, 3 ) ) ),
				'not one of the pages' => array(
					'anchor' => $this->products[2]->get_id(),
					'items'  => $this->picks( array( 2, 3 ) ),
				),
				'item taken twice'     => array(
					'items' => array(
						array(
							'product_id' => $this->products[1]->get_id(),
							'qty'        => 2,
						),
					),
				),
			) as $case => $overrides
		) {
			$result = $this->add( $overrides );
			$this->assertFalse( $result['success'], $case );
			$this->assertSame( 'fbt_anchor', $result['data']['code'], $case );
		}
		$this->assertCount( 0, WC()->cart->get_cart() );
	}

	/** More than the page item and max suggestions, or two of one suggestion, are refused. */
	public function test_the_box_size_and_repeats_are_limited() {
		$result = $this->add( array( 'items' => $this->picks( array( 1, 2, 3, 4 ) ) ) );
		$this->assertFalse( $result['success'] );
		$this->assertSame( 'over_capacity', $result['data']['code'] );

		$twice = $this->add(
			array(
				'items' => array_merge(
					$this->picks( array( 1 ) ),
					array(
						array(
							'product_id' => $this->products[2]->get_id(),
							'qty'        => 2,
						),
					)
				),
			)
		);
		$this->assertFalse( $twice['success'] );
		$this->assertSame( 'duplicate', $twice['data']['code'] );
	}

	/** Another campaign type ignores a posted anchor and stores none. */
	public function test_other_types_store_no_anchor() {
		$this->repo->save(
			$this->campaign['id'],
			array(
				'type'     => 'tiered',
				'products' => array( 'ids' => array( $this->products[1]->get_id(), $this->products[2]->get_id() ) ),
			)
		);
		$this->assertTrue( $this->add( array( 'items' => $this->picks( array( 1, 2 ) ) ) )['success'] );
		$this->assertArrayNotHasKey( 'anchor', $this->box_line()['mmbb_box'] );
	}

	/** A box in the cart is dropped when its page leaves the campaign. */
	public function test_the_cart_checks_the_anchor_again() {
		$this->assertTrue( $this->add()['success'] );
		$this->repo->save( $this->campaign['id'], array( 'fbt' => array( 'anchors' => array( $this->products[5]->get_id() ) ) ) );
		WC()->cart->calculate_totals();
		$this->assertNull( $this->box_line() );
	}

	/** There is no "Edit box" link for a box built on a product page. */
	public function test_no_edit_link_for_fbt_boxes() {
		update_option( Settings::OPTION, array_merge( Settings::defaults(), array( 'edit_from_cart' => true ) ) );
		$this->assertTrue( $this->add()['success'] );
		$line = $this->box_line();

		ob_start();
		( new Cart_Lines() )->edit_link( $line, $line['key'] );
		$this->assertSame( '', (string) ob_get_clean() );
	}
}
