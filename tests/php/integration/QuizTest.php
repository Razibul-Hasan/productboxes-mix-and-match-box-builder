<?php
/**
 * The preference quiz: matching, the result endpoint, the preview route, the cart and the order.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Tests\Integration;

defined( 'ABSPATH' ) || exit;

use MixMax\BoxBuilder\Analytics\Collector;
use MixMax\BoxBuilder\Campaigns\Campaign_Repository;
use MixMax\BoxBuilder\Campaigns\Config;
use MixMax\BoxBuilder\Campaigns\Templates;
use MixMax\BoxBuilder\Cart\Cart_Lines;
use MixMax\BoxBuilder\Cart\Order_Boxes;
use MixMax\BoxBuilder\Cart\Order_Display;
use MixMax\BoxBuilder\Settings\Settings;
use MixMax\BoxBuilder\Storefront\Payload;
use MixMax\BoxBuilder\Storefront\Quiz_Matcher;

/** A live quiz over a small catalog: two shelves (skin, hair), prices and a few products that must never be offered. */
class QuizTest extends \WP_UnitTestCase {
	/**
	 * Campaign storage.
	 *
	 * @var Campaign_Repository
	 */
	private $repo;

	/**
	 * Products by short name.
	 *
	 * @var \WC_Product[]
	 */
	private $p = array();

	/**
	 * Term ids: skin, hair.
	 *
	 * @var int[]
	 */
	private $terms = array();

	/**
	 * The live quiz campaign.
	 *
	 * @var array
	 */
	private $campaign;

	/** A catalog, a live quiz and an empty cart. */
	public function set_up() {
		parent::set_up();
		global $wp_rest_server;
		$wp_rest_server = null;
		rest_get_server();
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

		$skin        = wp_insert_term( 'Skin', 'product_cat' );
		$hair        = wp_insert_term( 'Hair', 'product_cat' );
		$this->terms = array(
			'skin' => (int) $skin['term_id'],
			'hair' => (int) $hair['term_id'],
		);

		// Name => { price, sales, category, extra }.
		$this->p['cleanser']    = $this->simple( 'Cleanser', '20.00', 10, 'skin' );
		$this->p['serum']       = $this->simple( 'Serum', '40.00', 50, 'skin' );
		$this->p['cream']       = $this->simple( 'Cream', '90.00', 5, 'skin' );
		$this->p['shampoo']     = $this->simple( 'Shampoo', '15.00', 30, 'hair' );
		$this->p['conditioner'] = $this->simple( 'Conditioner', '30.00', 20, 'hair' );
		$this->p['hidden']      = $this->simple( 'Hidden skin', '20.00', 999, 'skin', array( 'visibility' => 'hidden' ) );
		$this->p['soldout']     = $this->simple( 'Sold out skin', '20.00', 999, 'skin', array( 'stock' => 'outofstock' ) );
		$this->p['bestseller']  = $this->simple( 'Bestseller', '10.00', 100, '' );

		$campaign = $this->repo->create_from_template( 'blank', 'Find your routine', 'quiz' );
		$this->repo->save(
			$campaign['id'],
			array(
				'quiz' => array(
					'size'          => 2,
					'fallback'      => array( $this->p['bestseller']->get_id() ),
					'discount_type' => 'percent',
					'value'         => 10,
					'questions'     => array(
						array(
							'id'      => 'q1',
							'text'    => 'What is it for?',
							'answers' => array(
								array(
									'id'    => 'a1',
									'label' => 'Skin',
									'terms' => array( $this->terms['skin'] ),
								),
								array(
									'id'    => 'a2',
									'label' => 'Hair',
									'terms' => array( $this->terms['hair'] ),
								),
							),
						),
						array(
							'id'      => 'q2',
							'text'    => 'Budget?',
							'answers' => array(
								array(
									'id'        => 'a3',
									'label'     => 'Low',
									'price_max' => 25,
								),
								array(
									'id'        => 'a4',
									'label'     => 'Mid',
									'price_min' => 25,
									'price_max' => 60,
								),
								array(
									'id'        => 'a5',
									'label'     => 'High',
									'price_min' => 60,
								),
							),
						),
					),
				),
			)
		);
		$this->campaign = $this->repo->publish( $campaign['id'] );
	}

	/** Reset what a test changed. */
	public function tear_down() {
		$_POST    = array();
		$_REQUEST = array();
		if ( WC()->cart instanceof \WC_Cart ) {
			WC()->cart->empty_cart();
		}
		parent::tear_down();
	}

	/**
	 * A simple product.
	 *
	 * @param string $name  Name.
	 * @param string $price Price.
	 * @param int    $sales Total sales.
	 * @param string $shelf skin, hair or an empty string.
	 * @param array  $extra { stock: instock|outofstock, visibility: visible|hidden }.
	 * @return \WC_Product_Simple
	 */
	private function simple( $name, $price, $sales, $shelf, array $extra = array() ) {
		$product = new \WC_Product_Simple();
		$product->set_name( $name );
		$product->set_regular_price( $price );
		$product->set_total_sales( $sales );
		$product->set_stock_status( isset( $extra['stock'] ) ? $extra['stock'] : 'instock' );
		$product->set_catalog_visibility( isset( $extra['visibility'] ) ? $extra['visibility'] : 'visible' );
		$product->set_status( 'publish' );
		$product->save();
		if ( '' !== $shelf ) {
			wp_set_object_terms( $product->get_id(), array( $this->terms[ $shelf ] ), 'product_cat' );
		}
		return $product;
	}

	/**
	 * The ids of some products.
	 *
	 * @param string[] $names Short names.
	 * @return int[]
	 */
	private function ids( array $names ) {
		$ids = array();
		foreach ( $names as $name ) {
			$ids[] = $this->p[ $name ]->get_id();
		}
		return $ids;
	}

	/**
	 * The matcher's result for answers.
	 *
	 * @param string[] $answers Answer ids.
	 * @return int[]|null
	 */
	private function result( array $answers ) {
		$campaign = $this->repo->find( $this->campaign['id'] );
		return Quiz_Matcher::result( $campaign['config'], $answers, $campaign['id'] );
	}

	/**
	 * Call a wc-ajax endpoint and return its decoded JSON.
	 *
	 * @param string $action  Action after wc_ajax_.
	 * @param array  $request Request fields. A `null` removes a field.
	 * @return array
	 */
	private function call( $action, array $request ) {
		$_POST    = array_filter(
			$request,
			static function ( $value ) {
				return null !== $value;
			}
		);
		$_REQUEST = $_POST; // phpcs:ignore WordPress.Security.NonceVerification.Missing -- Test request; the handler under test verifies the nonce.

		ob_start();
		try {
			do_action( 'wc_ajax_' . $action );
		} catch ( \WPDieException $e ) {
			unset( $e );
		}
		$decoded = json_decode( (string) ob_get_clean(), true );
		return is_array( $decoded ) ? $decoded : array();
	}

	/**
	 * Ask for the result over the endpoint.
	 *
	 * @param array $overrides Request fields to change.
	 * @return array
	 */
	private function ask( array $overrides = array() ) {
		return $this->call(
			'mmbb_quiz_result',
			array_merge(
				array(
					'nonce'       => wp_create_nonce( 'mmbb_quiz_result' ),
					'campaign_id' => $this->campaign['id'],
					'answers'     => array( 'a1', 'a3' ),
				),
				$overrides
			)
		);
	}

	/**
	 * Add a box to the cart.
	 *
	 * @param string[] $names   Products to take, by short name.
	 * @param array    $overrides Request fields to change.
	 * @return array
	 */
	private function add( array $names, array $overrides = array() ) {
		$items = array();
		foreach ( $names as $name ) {
			$items[] = array(
				'product_id' => $this->p[ $name ]->get_id(),
				'qty'        => 1,
			);
		}
		return $this->call(
			'mmbb_add_box',
			array_merge(
				array(
					'nonce'       => wp_create_nonce( 'mmbb_add_box' ),
					'campaign_id' => $this->campaign['id'],
					'quiz'        => array( 'a1', 'a3' ),
					'items'       => $items,
				),
				$overrides
			)
		);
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

	/** Products that match every answer come first, best sellers first. */
	public function test_matching_by_terms_and_price_band() {
		// Skin and low: only the cleanser is skin under 25; the rest of the set comes from the price band.
		$result = $this->result( array( 'a1', 'a3' ) );
		$this->assertCount( 2, $result );
		$this->assertSame( $this->p['cleanser']->get_id(), $result[0] );

		// Skin and mid: the serum.
		$this->assertSame( $this->p['serum']->get_id(), $this->result( array( 'a1', 'a4' ) )[0] );

		// Hair and low: the shampoo.
		$this->assertSame( $this->p['shampoo']->get_id(), $this->result( array( 'a2', 'a3' ) )[0] );
	}

	/** With more matches than the size, the best sellers win. */
	public function test_best_sellers_win_among_matches() {
		$this->repo->save(
			$this->campaign['id'],
			array(
				'quiz' => array(
					'size'      => 1,
					'questions' => array(
						array(
							'id'      => 'q1',
							'text'    => 'Skin?',
							'answers' => array(
								array(
									'id'    => 'a1',
									'label' => 'Skin',
									'terms' => array( $this->terms['skin'] ),
								),
								array(
									'id'    => 'a2',
									'label' => 'Hair',
									'terms' => array( $this->terms['hair'] ),
								),
							),
						),
					),
				),
			)
		);
		$this->assertSame( array( $this->p['serum']->get_id() ), $this->result( array( 'a1' ) ) );
		$this->assertSame( array( $this->p['shampoo']->get_id() ), $this->result( array( 'a2' ) ) );
	}

	/** Hidden, out of stock and unpublished products are never offered. */
	public function test_unavailable_products_are_left_out() {
		$all = array();
		foreach ( array( array( 'a1', 'a3' ), array( 'a1', 'a4' ), array( 'a1', 'a5' ), array( 'a2', 'a3' ) ) as $answers ) {
			$all = array_merge( $all, $this->result( $answers ) );
		}
		$this->assertNotContains( $this->p['hidden']->get_id(), $all );
		$this->assertNotContains( $this->p['soldout']->get_id(), $all );

		wp_update_post(
			array(
				'ID'          => $this->p['cleanser']->get_id(),
				'post_status' => 'draft',
			)
		);
		Payload::bust();
		$this->assertNotContains( $this->p['cleanser']->get_id(), $this->result( array( 'a1', 'a3' ) ) );
	}

	/** A pinned combination shows its products, and only for exactly that combination. */
	public function test_pins() {
		$this->repo->save(
			$this->campaign['id'],
			array(
				'quiz' => array(
					'pins' => array(
						array(
							'answers' => array( 'a2', 'a5' ),
							'ids'     => $this->ids( array( 'conditioner', 'cream' ) ),
						),
						array(
							'answers' => array( 'a1', 'a5' ),
							'ids'     => $this->ids( array( 'soldout' ) ),
						),
					),
				),
			)
		);
		$this->assertSame( $this->ids( array( 'conditioner', 'cream' ) ), $this->result( array( 'a2', 'a5' ) ) );
		$this->assertNotSame( $this->ids( array( 'conditioner', 'cream' ) ), $this->result( array( 'a2', 'a4' ) ) );

		$unbuyable = $this->result( array( 'a1', 'a5' ) );
		$this->assertNotContains( $this->p['soldout']->get_id(), $unbuyable, 'A pin of products that cannot be bought falls back to the match.' );
		$this->assertContains( $this->p['cream']->get_id(), $unbuyable );
	}

	/** Gaps are filled from the fallback, then from the best sellers: the result is never empty. */
	public function test_gaps_are_filled_and_the_result_is_never_empty() {
		// Skin and high: only the cream. The fallback (the bestseller) fills the second place.
		$this->assertSame( $this->ids( array( 'cream', 'bestseller' ) ), $this->result( array( 'a1', 'a5' ) ) );

		// Nothing matches and there is no fallback: the best sellers fill the set.
		wp_trash_post( $this->p['cream']->get_id() );
		$this->repo->save( $this->campaign['id'], array( 'quiz' => array( 'fallback' => array() ) ) );
		$this->assertSame( $this->ids( array( 'bestseller', 'serum' ) ), $this->result( array( 'a1', 'a5' ) ) );
	}

	/** A result lists each product once and never more than the size. */
	public function test_the_result_is_bounded() {
		$this->repo->save( $this->campaign['id'], array( 'quiz' => array( 'size' => 1 ) ) );
		$this->assertCount( 1, $this->result( array( 'a1', 'a3' ) ) );
		$result = $this->result( array( 'a2', 'a3' ) );
		$this->assertSame( count( $result ), count( array_unique( $result ) ) );
	}

	/** Answers that are not one per question are refused. */
	public function test_invalid_answers_have_no_result() {
		$this->assertNull( $this->result( array( 'a1' ) ) );
		$this->assertNull( $this->result( array( 'a1', 'a1' ) ) );
		$this->assertNull( $this->result( array( 'a1', 'nope' ) ) );
		$this->assertNull( $this->result( array() ) );
	}

	/** Changing the quiz drops the cached result. */
	public function test_the_result_cache_follows_the_catalog_generation() {
		$first = $this->result( array( 'a2', 'a3' ) );
		$this->assertSame( $first, $this->result( array( 'a2', 'a3' ) ) );
		$this->repo->save( $this->campaign['id'], array( 'quiz' => array( 'size' => 1 ) ) );
		$this->assertCount( 1, $this->result( array( 'a2', 'a3' ) ) );
	}

	/** The result endpoint returns product rows and the set size. */
	public function test_the_result_endpoint() {
		$response = $this->ask();
		$this->assertTrue( $response['success'] );
		$this->assertSame( 2, $response['data']['set_size'] );
		$this->assertCount( 2, $response['data']['products'] );
		$first = $response['data']['products'][0];
		foreach ( array( 'id', 'product_id', 'variation_id', 'name', 'price', 'compare_at', 'stock', 'image', 'categories', 'url' ) as $key ) {
			$this->assertArrayHasKey( $key, $first );
		}
		$this->assertSame( $this->p['cleanser']->get_id(), $first['id'] );
		$this->assertSame( 2000, $first['price'] );
	}

	/** The endpoint answers for live quizzes only, and checks its nonce and its answers. */
	public function test_the_result_endpoint_guards() {
		$expired = $this->ask( array( 'nonce' => 'expired' ) );
		$this->assertFalse( $expired['success'] );
		$this->assertSame( 'mmbb_nonce_expired', $expired['data']['code'] );

		$invalid = $this->ask( array( 'answers' => array( 'a1', 'zzz' ) ) );
		$this->assertFalse( $invalid['success'] );
		$this->assertSame( 'quiz_answers', $invalid['data']['code'] );

		$missing = $this->ask( array( 'answers' => null ) );
		$this->assertSame( 'quiz_answers', $missing['data']['code'] );

		$none = $this->ask( array( 'campaign_id' => 999999 ) );
		$this->assertSame( 'campaign_not_found', $none['data']['code'] );

		$this->repo->save( $this->campaign['id'], array( 'type' => 'tiered' ) );
		$other = $this->ask();
		$this->assertFalse( $other['success'], 'Another box type has no quiz.' );
		$this->repo->save( $this->campaign['id'], array( 'type' => 'quiz' ) );

		$this->repo->unpublish( $this->campaign['id'] );
		$draft = $this->ask();
		$this->assertFalse( $draft['success'] );
		$this->assertSame( 'campaign_unavailable', $draft['data']['code'] );

		Settings::update( array( 'enabled' => false ) );
		$this->assertSame( 'campaign_unavailable', $this->ask()['data']['code'] );
	}

	/** The payload carries the questions without their products, and the endpoint for the result. */
	public function test_the_payload() {
		$campaign = $this->repo->find( $this->campaign['id'] );
		$payload  = Payload::build( $campaign );
		$quiz     = $payload['config']['quiz'];

		$this->assertSame( 2, $quiz['size'] );
		$this->assertSame( 'percent', $quiz['discount_type'] );
		$this->assertSame( 10, $quiz['value'] );
		$this->assertSame( '', $quiz['intro'] );
		$this->assertSame( array( 'q1', 'q2' ), array_column( $quiz['questions'], 'id' ) );
		$this->assertSame( 'What is it for?', $quiz['questions'][0]['text'] );
		$this->assertSame( array( 'a1', 'a2' ), array_column( $quiz['questions'][0]['answers'], 'id' ) );
		$this->assertSame( array( 'id', 'label', 'image' ), array_keys( $quiz['questions'][0]['answers'][0] ) );
		$this->assertNull( $quiz['questions'][0]['answers'][0]['image'] );
		$this->assertArrayNotHasKey( 'terms', $quiz['questions'][0]['answers'][0] );
		$this->assertArrayNotHasKey( 'fallback', $quiz );
		$this->assertArrayNotHasKey( 'pins', $quiz );
		$this->assertSame( array(), $payload['products'] );
		$this->assertStringContainsString( 'mmbb_quiz_result', $payload['cart']['quizResultUrl'] );
		$this->assertNotEmpty( $payload['cart']['quizNonce'] );

		$tiered = $this->repo->create_from_template( 'blank', 'Plain' );
		$plain  = Payload::build( $this->repo->find( $tiered['id'] ) );
		$this->assertSame( array(), $plain['config']['quiz']['questions'] );
		$this->assertArrayNotHasKey( 'quizResultUrl', $plain['cart'] );
	}

	/** An answer picture is shaped like a product picture. */
	public function test_an_answer_picture() {
		$attachment = self::factory()->attachment->create_upload_object( dirname( __DIR__, 2 ) . '/fixtures/answer.png' );
		if ( ! $attachment ) {
			$this->markTestSkipped( 'No test image to upload.' );
		}
		$campaign = $this->repo->find( $this->campaign['id'] );
		$campaign['config']['quiz']['questions'][0]['answers'][0]['image_id'] = $attachment;
		$image = Payload::build( $campaign )['config']['quiz']['questions'][0]['answers'][0]['image'];
		$this->assertSame( array( 'src', 'srcset', 'sizes', 'alt' ), array_keys( $image ) );
		$this->assertSame( 'Skin', $image['alt'] );
	}

	/** The full result is added with the discount, and the answers are kept on the box. */
	public function test_a_valid_quiz_box_is_added() {
		$result = $this->add( array( 'cleanser', 'bestseller' ) );
		$this->assertTrue( $result['success'] );

		$line = $this->box_line();
		$this->assertSame( array( 'a1', 'a3' ), $line['mmbb_box']['quiz_answers']['ids'] );
		$this->assertSame( array( 'Skin', 'Low' ), $line['mmbb_box']['quiz_answers']['labels'] );
		$this->assertCount( 2, $line['mmbb_box']['quiz_answers']['set'] );
		// 20.00 + 10.00, 10% off the full set.
		$this->assertSame( 3000, $line['mmbb_box']['quote']['subtotal'] );
		$this->assertSame( 300, $line['mmbb_box']['quote']['discount'] );
		WC()->cart->calculate_totals();
		$this->assertEqualsWithDelta( 27.0, (float) WC()->cart->get_cart_contents_total(), 0.001 );
		$this->assertNotNull( $this->box_line(), 'The box survives a reprice.' );
	}

	/** Part of the result is valid at full price, and the cart nudges to take the rest. */
	public function test_part_of_the_result_has_no_discount() {
		$this->assertTrue( $this->add( array( 'cleanser' ) )['success'] );
		$line = $this->box_line();
		$this->assertSame( 0, $line['mmbb_box']['quote']['discount'] );
		$data = wp_list_pluck( apply_filters( 'woocommerce_get_item_data', array(), $line ), 'value', 'key' );
		$this->assertStringContainsString( 'Add 1 more item to get 10% off', $data['Next discount'] );
	}

	/** Products outside the result, bad answers and repeats are refused. */
	public function test_invalid_quiz_boxes_are_rejected() {
		$foreign = $this->add( array( 'cleanser', 'cream' ) );
		$this->assertFalse( $foreign['success'] );
		$this->assertSame( 'foreign_product', $foreign['data']['code'] );

		foreach (
			array(
				'no answers'      => array( 'quiz' => null ),
				'one answer'      => array( 'quiz' => array( 'a1' ) ),
				'unknown answer'  => array( 'quiz' => array( 'a1', 'a9' ) ),
				'wrong order'     => array( 'quiz' => array( 'a3', 'a1' ) ),
				'too many'        => array( 'quiz' => array( 'a1', 'a3', 'a1', 'a3', 'a1', 'a3' ) ),
				'answers as text' => array( 'quiz' => 'a1' ),
			) as $case => $overrides
		) {
			$result = $this->add( array( 'cleanser' ), $overrides );
			$this->assertFalse( $result['success'], $case );
			$this->assertSame( 'quiz_answers', $result['data']['code'], $case );
		}

		$twice = $this->add(
			array(),
			array(
				'items' => array(
					array(
						'product_id' => $this->p['cleanser']->get_id(),
						'qty'        => 2,
					),
				),
			)
		);
		$this->assertFalse( $twice['success'] );
		$this->assertSame( 'duplicate', $twice['data']['code'] );

		$soldout = $this->add( array( 'soldout' ) );
		$this->assertFalse( $soldout['success'] );
		$this->assertCount( 0, WC()->cart->get_cart() );
	}

	/** Another box type ignores posted answers and stores none. */
	public function test_other_types_store_no_answers() {
		$this->repo->save(
			$this->campaign['id'],
			array(
				'type'     => 'tiered',
				'products' => array( 'ids' => $this->ids( array( 'cleanser', 'serum' ) ) ),
			)
		);
		$this->assertTrue( $this->add( array( 'cleanser', 'serum' ) )['success'] );
		$this->assertArrayNotHasKey( 'quiz_answers', $this->box_line()['mmbb_box'] );
	}

	/** A best seller moving up the list does not take a box out of the cart. */
	public function test_the_cart_keeps_the_result_it_was_added_with() {
		$this->assertTrue( $this->add( array( 'cleanser', 'bestseller' ) )['success'] );
		$this->p['shampoo']->set_total_sales( 100000 );
		$this->p['shampoo']->save();
		$this->p['cleanser']->set_total_sales( 0 );
		$this->p['cleanser']->save();
		Payload::bust();
		WC()->cart->calculate_totals();
		$this->assertNotNull( $this->box_line() );
	}

	/** The cart drops a box whose answers are no longer a question of the quiz. */
	public function test_the_cart_checks_the_answers_again() {
		$this->assertTrue( $this->add( array( 'cleanser' ) )['success'] );
		$this->repo->save(
			$this->campaign['id'],
			array(
				'quiz' => array(
					'questions' => array(
						array(
							'id'      => 'q9',
							'text'    => 'Something else?',
							'answers' => array(
								array(
									'id'    => 'a8',
									'label' => 'Yes',
								),
								array(
									'id'    => 'a9',
									'label' => 'No',
								),
							),
						),
					),
				),
			)
		);
		WC()->cart->calculate_totals();
		$this->assertNull( $this->box_line() );
	}

	/** The cart line says what the shopper answered. */
	public function test_the_line_lists_the_answers() {
		$this->add( array( 'cleanser', 'bestseller' ) );
		$line = $this->box_line();
		$data = wp_list_pluck( apply_filters( 'woocommerce_get_item_data', array(), $line ), 'value', 'key' );
		$this->assertSame( 'Skin · Low', $data['Your answers'] );
		$this->assertStringContainsString( '1 × Cleanser', $data['Contents'] );
	}

	/** A quiz box has nothing to reopen, so there is no "Edit box" link. */
	public function test_no_edit_link_for_quiz_boxes() {
		update_option( Settings::OPTION, array_merge( Settings::defaults(), array( 'edit_from_cart' => true ) ) );
		$this->assertTrue( $this->add( array( 'cleanser' ) )['success'] );
		$line = $this->box_line();

		ob_start();
		( new Cart_Lines() )->edit_link( $line, $line['key'] );
		$this->assertSame( '', (string) ob_get_clean() );
	}

	/** The order line carries the answers, in order screens and in emails. */
	public function test_the_order_line_carries_the_answers() {
		$this->add( array( 'cleanser', 'bestseller' ) );
		$line = $this->box_line();

		$order = wc_create_order();
		$item  = new \WC_Order_Item_Product();
		$item->set_name( 'Find your routine' );
		$order->add_item( $item );
		$order->save();
		( new Order_Boxes() )->copy_to_line_item( $item, $line['key'], $line, $order );
		$item->save();

		$this->assertSame( 'Skin · Low', $item->get_meta( 'Your answers' ) );

		$display = new Order_Display();
		$shown   = array();
		foreach ( $display->format_meta( $item->get_formatted_meta_data( '_', true ), $item ) as $meta ) {
			$shown[ $meta->key ] = $meta->display_value;
		}
		$this->assertStringContainsString( 'Skin · Low', wp_strip_all_tags( $shown['Your answers'] ) );

		$display->begin_email( $order, false, false, null );
		$in_email = array();
		foreach ( $display->format_meta( $item->get_formatted_meta_data( '_', true ), $item ) as $meta ) {
			$in_email[] = $meta->key;
		}
		$this->assertContains( 'Your answers', $in_email, 'Customer emails show the answers too.' );
	}

	/** The quiz events are stored for a quiz and refused for any other campaign. */
	public function test_quiz_analytics_events() {
		Settings::update( array( 'analytics_enabled' => true ) );
		$this->assertTrue( Collector::enabled() );

		$send = function ( $campaign_id, $event ) {
			$request = new \WP_REST_Request( 'POST', '/mmbb/v1/events' );
			$request->set_param( 'nonce', wp_create_nonce( 'mmbb_track' ) );
			$request->set_param( 'session', str_repeat( 'b', 32 ) );
			$request->set_param(
				'events',
				array(
					array(
						'campaign_id' => $campaign_id,
						'event'       => $event,
					),
				)
			);
			return rest_get_server()->dispatch( $request )->get_status();
		};
		$this->assertSame( 204, $send( $this->campaign['id'], 'quiz_start' ) );
		$this->assertSame( 204, $send( $this->campaign['id'], 'quiz_complete' ) );

		global $wpdb;
		$stored = $wpdb->get_col( $wpdb->prepare( 'SELECT event FROM %i WHERE campaign_id = %d ORDER BY id', $wpdb->prefix . 'mmbb_events', $this->campaign['id'] ) );
		$this->assertSame( array( 'quiz_start', 'quiz_complete' ), $stored );

		$other = $this->repo->create_from_template( 'blank', 'Tiered', 'tiered' );
		$this->repo->save( $other['id'], array( 'products' => array( 'ids' => $this->ids( array( 'cleanser', 'serum' ) ) ) ) );
		$this->repo->publish( $other['id'] );
		$this->assertSame( 400, $send( $other['id'], 'quiz_start' ) );
	}

	/** The editor's preview works for managers on a draft config, and for nobody else. */
	public function test_the_preview_route() {
		$send   = function ( array $body ) {
			$request = new \WP_REST_Request( 'POST', '/mmbb/v1/campaigns/quiz-preview' );
			$request->set_header( 'content-type', 'application/json' );
			$request->set_body( wp_json_encode( $body ) );
			return rest_get_server()->dispatch( $request );
		};
		$config = $this->repo->find( $this->campaign['id'] )['config'];
		$body   = array(
			'config'  => $config,
			'answers' => array( 'a1', 'a3' ),
		);

		wp_set_current_user( 0 );
		$this->assertSame( 401, $send( $body )->get_status() );
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'subscriber' ) ) );
		$this->assertSame( 403, $send( $body )->get_status() );

		$id = self::factory()->user->create( array( 'role' => 'administrator' ) );
		get_user_by( 'id', $id )->add_cap( 'manage_woocommerce' );
		wp_set_current_user( $id );

		$response = $send( $body );
		$this->assertSame( 200, $response->get_status() );
		$data = $response->get_data();
		$this->assertSame( 2, $data['set_size'] );
		$this->assertSame( $this->p['cleanser']->get_id(), $data['products'][0]['id'] );

		// An unsaved change is tried at once: the draft has one place only.
		$draft                           = $body;
		$draft['config']['quiz']['size'] = 1;
		$this->assertSame( 1, $send( $draft )->get_data()['set_size'] );
		$this->assertSame( 2, $this->repo->find( $this->campaign['id'] )['config']['quiz']['size'], 'Nothing is stored.' );

		$this->assertSame( 400, $send( array_merge( $body, array( 'answers' => array( 'a1' ) ) ) )->get_status() );
		$tiered                   = $body;
		$tiered['config']['type'] = 'tiered';
		$this->assertSame( 400, $send( $tiered )->get_status() );
	}

	/** A new quiz starts with three generic questions, size 3 and 10% off, and is valid once it has answers to match. */
	public function test_the_starter_quiz() {
		$partial = Templates::starter( 'quiz' );
		$config  = Config::sanitize( $partial );
		$this->assertSame( 'quiz', $config['type'] );
		$this->assertSame( 3, $config['quiz']['size'] );
		$this->assertSame( 10, $config['quiz']['value'] );
		$this->assertCount( 3, $config['quiz']['questions'] );
		$this->assertSame( array(), Config::validate( $config ) );
		$price = $config['quiz']['questions'][2]['answers'];
		$this->assertSame( array( 0, 25 ), array( $price[0]['price_min'], $price[0]['price_max'] ) );
		$this->assertSame( array( 25, 60 ), array( $price[1]['price_min'], $price[1]['price_max'] ) );
		$this->assertSame( array( 60, 0 ), array( $price[2]['price_min'], $price[2]['price_max'] ) );
		$this->assertFalse( $config['extras']['gift_message'] );
		$this->assertFalse( $config['extras']['gift_wrap']['enabled'] );
		$this->assertFalse( $config['extras']['free_gift']['enabled'] );

		$created = $this->repo->create_from_template( 'blank', 'New quiz', 'quiz' );
		$this->assertSame( 'quiz', $created['config']['type'] );
		$this->assertCount( 3, $created['config']['quiz']['questions'] );
	}
}
