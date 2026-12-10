<?php
/**
 * Campaign REST routes.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Tests\Integration;

defined( 'ABSPATH' ) || exit;

use MixMax\BoxBuilder\Campaigns\Campaign_Repository;
use MixMax\BoxBuilder\Rest\Campaigns_Controller;

/** The campaign routes are manager-only, validate input and match their schema. */
class RestCampaignsTest extends \WP_UnitTestCase {
	/**
	 * Campaign storage.
	 *
	 * @var Campaign_Repository
	 */
	private $repo;

	/** Create a REST server and sign in as a store manager. */
	public function set_up() {
		parent::set_up();
		global $wp_rest_server;
		$wp_rest_server = null;
		rest_get_server();
		$this->repo = new Campaign_Repository();
		$this->sign_in_manager();
	}

	/** Sign in as an administrator with the WooCommerce capability. */
	private function sign_in_manager() {
		$id = self::factory()->user->create( array( 'role' => 'administrator' ) );
		get_user_by( 'id', $id )->add_cap( 'manage_woocommerce' );
		wp_set_current_user( $id );
	}

	/**
	 * Dispatch a request.
	 *
	 * @param string $method HTTP method.
	 * @param string $route  Route.
	 * @param array  $body   JSON body (non-GET) or query params (GET).
	 * @return \WP_REST_Response
	 */
	private function send( $method, $route, array $body = array() ) {
		$request = new \WP_REST_Request( $method, $route );
		if ( 'GET' === $method ) {
			$request->set_query_params( $body );
		} elseif ( ! empty( $body ) ) {
			$request->set_header( 'content-type', 'application/json' );
			$request->set_body( wp_json_encode( $body ) );
		}
		return rest_get_server()->dispatch( $request );
	}

	/**
	 * Create a campaign through the REST API.
	 *
	 * @param string $template Template id.
	 * @return int
	 */
	private function make_campaign( $template = 'holiday' ) {
		$response = $this->send( 'POST', '/mmbb/v1/campaigns', array( 'template' => $template ) );
		$this->assertSame( 201, $response->get_status() );
		$data = $response->get_data();
		return $data['id'];
	}

	/**
	 * Create a published simple product.
	 *
	 * @return int
	 */
	private function make_product() {
		$product = new \WC_Product_Simple();
		$product->set_name( 'Bar' );
		$product->set_regular_price( '4.50' );
		$product->set_status( 'publish' );
		$product->save();
		return $product->get_id();
	}

	/**
	 * Every route with a valid body. `{id}` is replaced by an existing campaign.
	 *
	 * @return array
	 */
	public function route_provider() {
		return array(
			'list'      => array( 'GET', '/mmbb/v1/campaigns', array() ),
			'create'    => array( 'POST', '/mmbb/v1/campaigns', array( 'template' => 'blank' ) ),
			'get'       => array( 'GET', '/mmbb/v1/campaigns/{id}', array() ),
			'put'       => array( 'PUT', '/mmbb/v1/campaigns/{id}', array( 'config' => array() ) ),
			'patch'     => array( 'PATCH', '/mmbb/v1/campaigns/{id}', array( 'config' => array() ) ),
			'delete'    => array( 'DELETE', '/mmbb/v1/campaigns/{id}', array() ),
			'duplicate' => array( 'POST', '/mmbb/v1/campaigns/{id}/duplicate', array() ),
			'publish'   => array( 'POST', '/mmbb/v1/campaigns/{id}/publish', array( 'placement' => 'none' ) ),
			'preview'   => array( 'GET', '/mmbb/v1/campaigns/{id}/preview', array() ),
			'empty'     => array( 'DELETE', '/mmbb/v1/campaigns/trash', array() ),
			'bulk'      => array(
				'POST',
				'/mmbb/v1/campaigns/bulk',
				array(
					'action' => 'pause',
					'ids'    => array( '{id}' ),
				),
			),
		);
	}

	/**
	 * Replace the `{id}` placeholder with a real campaign id.
	 *
	 * @param string $route Route.
	 * @param array  $body  Body.
	 * @param int    $id    Campaign id.
	 * @return array Route and body.
	 */
	private function fill_id( $route, array $body, $id ) {
		if ( isset( $body['ids'] ) ) {
			$body['ids'] = array( $id );
		}
		return array( str_replace( '{id}', (string) $id, $route ), $body );
	}

	/**
	 * Logged-out requests get 401.
	 *
	 * @dataProvider route_provider
	 *
	 * @param string $method HTTP method.
	 * @param string $route  Route.
	 * @param array  $body   Body.
	 */
	public function test_logged_out_gets_401( $method, $route, array $body ) {
		$id = $this->make_campaign();

		list( $route, $body ) = $this->fill_id( $route, $body, $id );

		wp_set_current_user( 0 );
		$this->assertSame( 401, $this->send( $method, $route, $body )->get_status(), $method . ' ' . $route );
	}

	/**
	 * Non-managers get 403.
	 *
	 * @dataProvider route_provider
	 *
	 * @param string $method HTTP method.
	 * @param string $route  Route.
	 * @param array  $body   Body.
	 */
	public function test_subscriber_gets_403( $method, $route, array $body ) {
		$id = $this->make_campaign();

		list( $route, $body ) = $this->fill_id( $route, $body, $id );

		wp_set_current_user( self::factory()->user->create( array( 'role' => 'subscriber' ) ) );
		$this->assertSame( 403, $this->send( $method, $route, $body )->get_status(), $method . ' ' . $route );
	}

	/** Bad arguments are rejected with 400. */
	public function test_invalid_args() {
		$this->assertSame( 400, $this->send( 'GET', '/mmbb/v1/campaigns', array( 'per_page' => 51 ) )->get_status() );
		$this->assertSame( 400, $this->send( 'GET', '/mmbb/v1/campaigns', array( 'status' => 'nope' ) )->get_status() );
		$this->assertSame( 400, $this->send( 'POST', '/mmbb/v1/campaigns', array( 'template' => 'nope' ) )->get_status() );
	}

	/** Creating returns a draft that carries exactly the documented keys. */
	public function test_create_matches_schema() {
		$response = $this->send( 'POST', '/mmbb/v1/campaigns', array( 'template' => 'holiday' ) );
		$this->assertSame( 201, $response->get_status() );

		$data       = $response->get_data();
		$controller = new Campaigns_Controller();
		$schema     = $controller->get_item_schema();
		$this->assertEqualSets( array_keys( $schema['properties'] ), array_keys( $data ) );
		$this->assertSame( 'draft', $data['status'] );
		$this->assertSame( 'tiered', $data['type'] );
	}

	/** Create a box: `type` starts a blank draft from that type's rules. */
	public function test_create_with_type() {
		$tiered = $this->send(
			'POST',
			'/mmbb/v1/campaigns',
			array(
				'title' => 'Holiday treat box',
				'type'  => 'tiered',
			)
		)->get_data();
		$this->assertSame( 'Holiday treat box', $tiered['title'] );
		$this->assertSame( 'draft', $tiered['status'] );
		$this->assertSame( 'tiered', $tiered['config']['type'] );
		$this->assertSame( array( 4, 6 ), array_column( $tiered['config']['tiers'], 'qty' ) );

		$fixed = $this->send( 'POST', '/mmbb/v1/campaigns', array( 'type' => 'fixed' ) )->get_data();
		$this->assertSame( 'fixed', $fixed['config']['type'] );
		$this->assertSame( array( 6 ), array_column( $fixed['config']['sizes'], 'qty' ) );

		$bundle = $this->send( 'POST', '/mmbb/v1/campaigns', array( 'type' => 'bundle' ) )->get_data();
		$this->assertSame( 'bundle', $bundle['config']['type'] );
		$this->assertSame( 3, $bundle['config']['bundle']['qty'] );
		$this->assertSame( 3, $bundle['config']['box']['capacity'] );

		$curated = $this->send( 'POST', '/mmbb/v1/campaigns', array( 'type' => 'curated' ) )->get_data();
		$this->assertSame( 'curated', $curated['config']['type'] );
		$this->assertSame( 10, (int) $curated['config']['curated']['value'] );

		// A preset keeps its own rules; the type only applies to the blank template.
		$preset = $this->send(
			'POST',
			'/mmbb/v1/campaigns',
			array(
				'template' => 'snack',
				'type'     => 'tiered',
			)
		)->get_data();
		$this->assertSame( 'bundle', $preset['config']['type'] );

		$this->assertSame( 400, $this->send( 'POST', '/mmbb/v1/campaigns', array( 'type' => 'mystery' ) )->get_status() );
	}

	/** The list returns items, totals, counts and honours filters. */
	public function test_list_and_filters() {
		$this->send( 'POST', '/mmbb/v1/campaigns', array( 'title' => 'Alpha special' ) );
		$this->send( 'POST', '/mmbb/v1/campaigns', array( 'title' => 'Beta bundle' ) );
		$this->make_campaign();

		$response = $this->send( 'GET', '/mmbb/v1/campaigns' );
		$this->assertSame( 200, $response->get_status() );
		$data = $response->get_data();
		$this->assertEqualSets( array( 'items', 'total', 'pages', 'counts', 'trash_days' ), array_keys( $data ) );
		$this->assertSame( 3, $data['total'] );
		$this->assertArrayHasKey( 'X-WP-Total', $response->get_headers() );

		$drafts = $this->send( 'GET', '/mmbb/v1/campaigns', array( 'status' => 'draft' ) )->get_data();
		$this->assertSame( 3, $drafts['total'] );

		// "live" is accepted (active plus ending soon) and nothing is live yet.
		$live = $this->send( 'GET', '/mmbb/v1/campaigns', array( 'status' => 'live' ) );
		$this->assertSame( 200, $live->get_status() );
		$this->assertSame( 0, $live->get_data()['total'] );
		$this->assertSame( 0, $data['counts']['live'] );

		$fixed = $this->send( 'GET', '/mmbb/v1/campaigns', array( 'type' => 'fixed' ) )->get_data();
		foreach ( $fixed['items'] as $item ) {
			$this->assertSame( 'fixed', $item['type'] );
		}

		$found = $this->send( 'GET', '/mmbb/v1/campaigns', array( 'search' => 'Alpha' ) )->get_data();
		$this->assertSame( 1, $found['total'] );
		$this->assertSame( 'Alpha special', $found['items'][0]['title'] );
	}

	/** Fetching one campaign works and unknown ids are 404. */
	public function test_get_item() {
		$id       = $this->make_campaign();
		$response = $this->send( 'GET', '/mmbb/v1/campaigns/' . $id );
		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( $id, $response->get_data()['id'] );

		$missing = $this->send( 'GET', '/mmbb/v1/campaigns/999999' );
		$this->assertSame( 404, $missing->get_status() );
		$this->assertSame( 'mmbb_not_found', $missing->get_data()['code'] );
	}

	/** PATCH merges, PUT replaces and the container product cannot be set. */
	public function test_update_patch_and_put() {
		$id = $this->make_campaign();

		$patched = $this->send( 'PATCH', '/mmbb/v1/campaigns/' . $id, array( 'config' => array( 'design' => array( 'headline' => 'New' ) ) ) );
		$this->assertSame( 200, $patched->get_status() );
		$data = $patched->get_data();
		$this->assertSame( 'New', $data['config']['design']['headline'] );
		$this->assertNotEmpty( $data['config']['tiers'] );

		$put = $this->send( 'PUT', '/mmbb/v1/campaigns/' . $id, array( 'config' => array( 'type' => 'bundle' ) ) );
		$this->assertSame( 200, $put->get_status() );
		$data = $put->get_data();
		$this->assertSame( 'bundle', $data['type'] );
		$this->assertSame( array(), $data['config']['tiers'] );

		$missing = $this->send( 'PUT', '/mmbb/v1/campaigns/' . $id, array( 'title' => 'Only title' ) );
		$this->assertSame( 400, $missing->get_status() );

		$ignored = $this->send( 'PATCH', '/mmbb/v1/campaigns/' . $id, array( 'config' => array( 'container_product_id' => 123 ) ) );
		$this->assertSame( 200, $ignored->get_status() );
		$this->assertSame( 0, $ignored->get_data()['config']['container_product_id'] );
	}

	/** Titles are sanitized. */
	public function test_title_is_sanitized() {
		$id       = $this->make_campaign();
		$response = $this->send( 'PATCH', '/mmbb/v1/campaigns/' . $id, array( 'title' => '<b>X</b>' ) );
		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( 'X', $response->get_data()['title'] );
	}

	/** Deleting trashes the campaign. */
	public function test_delete_trashes_campaign() {
		$id       = $this->make_campaign();
		$response = $this->send( 'DELETE', '/mmbb/v1/campaigns/' . $id );
		$this->assertSame( 200, $response->get_status() );
		$data = $response->get_data();
		$this->assertTrue( $data['deleted'] );
		$this->assertSame( $id, $data['previous']['id'] );
		$this->assertSame( 'trash', get_post_status( $id ) );
	}

	/** Deleting also trashes the container product. */
	public function test_delete_trashes_container_product() {
		$id      = $this->make_campaign();
		$product = new \WC_Product_Simple();
		$product->set_name( 'Container' );
		$product->set_status( 'publish' );
		$product->save();
		$pid = $product->get_id();
		update_post_meta( $pid, '_mmbb_campaign_id', $id );
		$this->repo->set_container_product( $id, $pid );

		$this->assertSame( 200, $this->send( 'DELETE', '/mmbb/v1/campaigns/' . $id )->get_status() );
		$this->assertSame( 'trash', get_post_status( $pid ) );
	}

	/** Duplicating creates a new draft copy. */
	public function test_duplicate() {
		$id       = $this->make_campaign();
		$response = $this->send( 'POST', '/mmbb/v1/campaigns/' . $id . '/duplicate' );
		$this->assertSame( 201, $response->get_status() );
		$data = $response->get_data();
		$this->assertNotSame( $id, $data['id'] );
		$this->assertStringEndsWith( '(copy)', $data['title'] );
	}

	/** Publishing validates placement and config, then goes live. */
	public function test_publish() {
		$blank = $this->make_campaign( 'blank' );
		$route = '/mmbb/v1/campaigns/' . $blank . '/publish';

		$this->assertSame( 400, $this->send( 'POST', $route, array( 'placement' => 'sideways' ) )->get_status() );

		$post     = self::factory()->post->create( array( 'post_type' => 'post' ) );
		$response = $this->send(
			'POST',
			$route,
			array(
				'placement' => 'existing_page',
				'page_id'   => $post,
			)
		);
		$this->assertSame( 400, $response->get_status() );
		$this->assertSame( 'mmbb_invalid_page', $response->get_data()['code'] );

		$response = $this->send( 'POST', $route, array( 'placement' => 'new_page' ) );
		$this->assertSame( 400, $response->get_status() );
		$this->assertSame( 'mmbb_page_title_required', $response->get_data()['code'] );

		$response = $this->send( 'POST', $route, array( 'placement' => 'none' ) );
		$this->assertSame( 422, $response->get_status() );
		$data = $response->get_data();
		$this->assertSame( 'mmbb_invalid_config', $data['code'] );
		$codes = wp_list_pluck( $data['data']['errors'], 'code' );
		$this->assertContains( 'tiers_required', $codes );
		foreach ( $data['data']['errors'] as $error ) {
			if ( 'tiers_required' === $error['code'] ) {
				$this->assertNotSame( '', $error['message'] );
			}
		}

		$valid = $this->make_campaign( 'holiday' );
		$patch = $this->send(
			'PATCH',
			'/mmbb/v1/campaigns/' . $valid,
			array(
				'config' => array(
					'products' => array( 'ids' => array( $this->make_product() ) ),
					'box'      => array(
						'allow_duplicates' => true,
						'max_per_product'  => 48,
					),
					'schedule' => array( 'countdown_end' => gmdate( 'c', time() + WEEK_IN_SECONDS ) ),
				),
			)
		);
		$this->assertSame( 200, $patch->get_status() );

		$response = $this->send( 'POST', '/mmbb/v1/campaigns/' . $valid . '/publish', array( 'placement' => 'none' ) );
		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( 'active', $response->get_data()['status'] );
	}

	/** Preview returns the storefront payload. */
	public function test_preview() {
		$id       = $this->make_campaign();
		$response = $this->send( 'GET', '/mmbb/v1/campaigns/' . $id . '/preview' );
		$this->assertSame( 200, $response->get_status() );
		$this->assertEqualSets( array( 'id', 'title', 'status', 'preview', 'config', 'view', 'colors', 'styleVars', 'settings', 'products', 'freeGift', 'money', 'now' ), array_keys( $response->get_data() ) );
	}

	/** POST previews an unsaved draft: sanitized, fresh products, and nothing stored. */
	public function test_preview_draft_is_not_saved() {
		$id     = $this->make_campaign();
		$before = get_post_meta( $id, '_mmbb_config', true );
		$one    = $this->make_product();
		$two    = $this->make_product();

		// Warm the product cache for the saved config first.
		$this->send( 'GET', '/mmbb/v1/campaigns/' . $id . '/preview' );

		$config                    = $this->repo->find( $id )['config'];
		$config['products']['ids'] = array( $one, $two );
		$config['box']['capacity'] = 999;
		$config['design']['intro'] = '<b>Hello</b> there';
		$response                  = $this->send(
			'POST',
			'/mmbb/v1/campaigns/' . $id . '/preview',
			array(
				'title'  => 'Draft <i>name</i>',
				'config' => $config,
			)
		);
		$this->assertSame( 200, $response->get_status() );
		$data = $response->get_data();
		$this->assertTrue( $data['preview'] );
		$this->assertSame( 'Draft name', $data['title'] );
		$this->assertSame( 48, $data['config']['box']['capacity'] );
		$this->assertStringNotContainsString( '<b>', $data['config']['design']['intro'] );
		$this->assertEqualSets( array( $one, $two ), wp_list_pluck( $data['products'], 'id' ) );
		$this->assertArrayNotHasKey( 'cart', $data );

		$this->assertSame( $before, get_post_meta( $id, '_mmbb_config', true ) );
		$this->assertNotSame( 'Draft name', get_the_title( $id ) );
	}

	/** Every box carries a preview URL with only its id and a nonce for this user. */
	public function test_preview_url() {
		$id   = $this->make_campaign();
		$url  = $this->send( 'GET', '/mmbb/v1/campaigns/' . $id )->get_data()['preview_url'];
		$args = array();
		wp_parse_str( (string) wp_parse_url( $url, PHP_URL_QUERY ), $args );
		$this->assertEqualSets( array( 'mmbb_preview', '_wpnonce' ), array_keys( $args ) );
		$this->assertSame( (string) $id, $args['mmbb_preview'] );
		$this->assertSame( 1, wp_verify_nonce( $args['_wpnonce'], 'mmbb_preview_' . $id ) );
		$this->assertStringStartsWith( home_url( '/' ), $url );
	}

	/** The draft preview needs the store capability like every admin route. */
	public function test_preview_draft_needs_capability() {
		$id = $this->make_campaign();
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'subscriber' ) ) );
		$response = $this->send( 'POST', '/mmbb/v1/campaigns/' . $id . '/preview', array( 'config' => array() ) );
		$this->assertContains( $response->get_status(), array( 401, 403 ) );
	}

	/** Bulk actions report one result per id. */
	public function test_bulk() {
		$one = $this->make_campaign();
		$two = $this->make_campaign();
		$this->repo->publish( $one );
		$this->repo->publish( $two );

		$response = $this->send(
			'POST',
			'/mmbb/v1/campaigns/bulk',
			array(
				'action' => 'pause',
				'ids'    => array( $one, $two ),
			)
		);
		$this->assertSame( 200, $response->get_status() );
		$results = $response->get_data()['results'];
		$this->assertTrue( $results[0]['ok'] );
		$this->assertTrue( $results[1]['ok'] );
		$this->assertSame( 'paused', $this->repo->find( $one )['status'] );
		$this->assertSame( 'paused', $this->repo->find( $two )['status'] );

		$response = $this->send(
			'POST',
			'/mmbb/v1/campaigns/bulk',
			array(
				'action' => 'delete',
				'ids'    => array( $one, 999999 ),
			)
		);
		$results  = $response->get_data()['results'];
		$this->assertTrue( $results[0]['ok'] );
		$this->assertFalse( $results[1]['ok'] );
		$this->assertSame( 'mmbb_not_found', $results[1]['code'] );

		$bad = $this->send(
			'POST',
			'/mmbb/v1/campaigns/bulk',
			array(
				'action' => 'explode',
				'ids'    => array( $two ),
			)
		);
		$this->assertSame( 400, $bad->get_status() );

		$empty = $this->send(
			'POST',
			'/mmbb/v1/campaigns/bulk',
			array(
				'action' => 'pause',
				'ids'    => array(),
			)
		);
		$this->assertSame( 400, $empty->get_status() );
	}

	/** The trash tab lists trashed boxes with their dates; the other tabs leave them out. */
	public function test_trash_list() {
		$kept    = $this->make_campaign();
		$trashed = $this->make_campaign();
		$this->repo->delete( $trashed );

		$all = $this->send( 'GET', '/mmbb/v1/campaigns' )->get_data();
		$this->assertSame( array( $kept ), array_column( $all['items'], 'id' ) );
		$this->assertSame( 1, $all['counts']['all'] );
		$this->assertSame( 1, $all['counts']['trash'] );
		$this->assertSame( EMPTY_TRASH_DAYS, $all['trash_days'] );
		$this->assertNull( $all['items'][0]['trashed'] );

		$trash = $this->send( 'GET', '/mmbb/v1/campaigns', array( 'status' => 'trash' ) )->get_data();
		$this->assertSame( array( $trashed ), array_column( $trash['items'], 'id' ) );
		$row = $trash['items'][0];
		$this->assertNotNull( $row['trashed'] );
		$this->assertSame( EMPTY_TRASH_DAYS * DAY_IN_SECONDS, strtotime( $row['purge_date'] ) - strtotime( $row['trashed'] ) );
	}

	/** Restore puts a published box back published, with the same container product. */
	public function test_restore_keeps_status_and_container() {
		$id      = $this->make_campaign();
		$product = new \WC_Product_Simple();
		$product->set_name( 'Container' );
		$product->set_status( 'publish' );
		$product->save();
		$pid = $product->get_id();
		update_post_meta( $pid, '_mmbb_campaign_id', $id );
		$this->repo->set_container_product( $id, $pid );
		$this->repo->publish( $id );
		$this->repo->delete( $id );

		$response = $this->send(
			'POST',
			'/mmbb/v1/campaigns/bulk',
			array(
				'action' => 'restore',
				'ids'    => array( $id ),
			)
		);
		$this->assertTrue( $response->get_data()['results'][0]['ok'] );
		$this->assertSame( 'publish', get_post_status( $id ) );
		$this->assertSame( 'publish', get_post_status( $pid ) );
		$this->assertSame( $pid, $this->repo->find( $id )['config']['container_product_id'] );
	}

	/** A draft comes back as a draft. */
	public function test_restore_draft() {
		$id = $this->make_campaign();
		$this->repo->delete( $id );
		$this->assertInstanceOf( \WP_Error::class, $this->repo->restore( $this->make_campaign() ) );
		$this->assertSame( 'draft', $this->repo->restore( $id )['post_status'] );
	}

	/** Trash actions only touch boxes in the trash. */
	public function test_trash_actions_need_trashed_boxes() {
		$live = $this->make_campaign();
		foreach ( array( 'restore', 'delete_forever' ) as $action ) {
			$result = $this->send(
				'POST',
				'/mmbb/v1/campaigns/bulk',
				array(
					'action' => $action,
					'ids'    => array( $live ),
				)
			)->get_data()['results'][0];
			$this->assertFalse( $result['ok'] );
			$this->assertSame( 'mmbb_not_in_trash', $result['code'] );
		}
		$this->assertSame( 'draft', get_post_status( $live ) );
	}

	/** Delete permanently and Empty trash remove boxes for good. */
	public function test_delete_forever_and_empty_trash() {
		$one  = $this->make_campaign();
		$two  = $this->make_campaign();
		$kept = $this->make_campaign();
		$this->repo->delete( $one );
		$this->repo->delete( $two );

		$this->send(
			'POST',
			'/mmbb/v1/campaigns/bulk',
			array(
				'action' => 'delete_forever',
				'ids'    => array( $one ),
			)
		);
		$this->assertNull( get_post( $one ) );

		$response = $this->send( 'DELETE', '/mmbb/v1/campaigns/trash' );
		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( 1, $response->get_data()['deleted'] );
		$this->assertNull( get_post( $two ) );
		$this->assertSame( 'draft', get_post_status( $kept ) );
	}
}
