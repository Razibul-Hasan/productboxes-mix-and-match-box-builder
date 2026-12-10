<?php
/**
 * The hidden product that carries a box through the cart.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Cart;

use MixMax\BoxBuilder\Campaigns\Campaign_Repository;
use MixMax\BoxBuilder\Campaigns\Placement;
use MixMax\BoxBuilder\Campaigns\Post_Type;

defined( 'ABSPATH' ) || exit;

/** One hidden, zero-priced simple product per campaign. The server prices the cart line. */
final class Container_Products {
	/** Product meta that marks a container and names its campaign. */
	const META = '_mmbb_campaign_id';

	/** Product meta holding the photo we set, so a photo chosen in WooCommerce is never overwritten. */
	const META_IMAGE = '_mmbb_synced_image';

	/**
	 * Campaign ids being set up, so a save inside ensure() does not start a second run.
	 *
	 * @var int[]
	 */
	private static $busy = array();

	/**
	 * While true, container products are purchasable (set around our own add to cart).
	 *
	 * @var bool
	 */
	private static $allow = false;

	/** Register hooks. */
	public function register() {
		add_filter( 'mmbb_ensure_container_product', array( $this, 'filter_ensure' ), 10, 2 );
		add_action( 'mmbb_campaign_saved', array( $this, 'on_campaign_saved' ), 10, 2 );
		add_action( 'transition_post_status', array( $this, 'on_status_change' ), 10, 3 );
		add_filter( 'woocommerce_is_purchasable', array( $this, 'filter_purchasable' ), 10, 2 );
		add_filter( 'display_post_states', array( $this, 'post_states' ), 10, 2 );
		add_action( 'edit_form_top', array( $this, 'edit_screen_warning' ) );
		add_action( 'template_redirect', array( $this, 'redirect_product_page' ) );
	}

	/**
	 * The container is a published, hidden product, so its own page still opens, with a price of
	 * zero and nothing to buy. Send visitors to the box's page instead, or show a 404 when the box
	 * has none.
	 */
	public function redirect_product_page() {
		if ( ! is_singular( 'product' ) ) {
			return;
		}
		$target = self::product_page_target( (int) get_queried_object_id() );
		if ( null === $target ) {
			return;
		}
		if ( '' !== $target ) {
			wp_safe_redirect( $target, 302 );
			exit;
		}
		global $wp_query;
		$wp_query->set_404();
		status_header( 404 );
		nocache_headers();
	}

	/**
	 * Where a container product's page should lead.
	 *
	 * @param int $product_id Product id.
	 * @return string|null The box page address, '' for a 404, or null when the product is not a container.
	 */
	public static function product_page_target( $product_id ) {
		$campaign_id = (int) get_post_meta( $product_id, self::META, true );
		if ( $campaign_id < 1 ) {
			return null;
		}
		$campaign = ( new Campaign_Repository() )->find( $campaign_id );
		$page     = $campaign ? Placement::page( $campaign ) : null;
		if ( ! $page || 'publish' !== $page->post_status || (int) $page->ID === (int) $product_id || ! in_array( $page->post_type, array( 'page', 'post' ), true ) ) {
			return '';
		}
		return (string) get_permalink( $page );
	}

	/**
	 * Let our own add to cart through for the length of a callback.
	 *
	 * @param callable $callback Work to do while container products are purchasable.
	 * @return mixed What the callback returns.
	 */
	public static function while_allowed( $callback ) {
		self::$allow = true;
		try {
			return call_user_func( $callback );
		} finally {
			self::$allow = false;
		}
	}

	/**
	 * Whether a product is a campaign container.
	 *
	 * @param \WC_Product $product Product.
	 * @return bool
	 */
	public static function is_container( $product ) {
		return $product instanceof \WC_Product && (int) $product->get_meta( self::META ) > 0;
	}

	/**
	 * Create or find the container for a campaign.
	 *
	 * @param int $campaign_id Campaign id.
	 * @return int|\WP_Error Product id.
	 */
	public static function ensure( $campaign_id ) {
		$campaign_id = absint( $campaign_id );
		$repo        = new Campaign_Repository();
		$campaign    = $repo->find( $campaign_id );
		if ( ! $campaign ) {
			return new \WP_Error( 'mmbb_not_found', __( 'Campaign not found.', 'productboxes-mix-and-match-box-builder' ), array( 'status' => 404 ) );
		}
		if ( isset( self::$busy[ $campaign_id ] ) ) {
			return (int) $campaign['config']['container_product_id'];
		}
		self::$busy[ $campaign_id ] = true;

		try {
			$existing = self::existing( $campaign );
			if ( $existing instanceof \WC_Product ) {
				self::sync_title( $existing, $campaign['title'] );
				self::sync_image( $existing, $campaign );
				return (int) $existing->get_id();
			}

			$product = new \WC_Product_Simple();
			$product->set_name( self::title( $campaign['title'] ) );
			$product->set_status( 'publish' );
			$product->set_catalog_visibility( 'hidden' );
			$product->set_manage_stock( false );
			$product->set_stock_status( 'instock' );
			$product->set_regular_price( '0' );
			$product->set_sold_individually( false );
			$product->update_meta_data( self::META, (int) $campaign_id );
			self::apply_image( $product, $campaign );
			$product_id = $product->save();
			if ( ! $product_id ) {
				return new \WP_Error( 'mmbb_container_failed', __( 'The box product could not be created.', 'productboxes-mix-and-match-box-builder' ), array( 'status' => 500 ) );
			}

			$set = $repo->set_container_product( $campaign_id, (int) $product_id );
			if ( is_wp_error( $set ) ) {
				return $set;
			}
			return (int) $product_id;
		} finally {
			unset( self::$busy[ $campaign_id ] );
		}
	}

	/**
	 * The campaign's container product when it still exists, is not trashed and carries the marker.
	 *
	 * @param array $campaign Campaign from the repository.
	 * @return \WC_Product|null
	 */
	private static function existing( array $campaign ) {
		$id = (int) $campaign['config']['container_product_id'];
		if ( $id < 1 ) {
			return null;
		}
		$product = wc_get_product( $id );
		if ( ! $product instanceof \WC_Product || 'trash' === $product->get_status() ) {
			return null;
		}
		return (int) $product->get_meta( self::META ) === (int) $campaign['id'] ? $product : null;
	}

	/**
	 * Keep the product title equal to the campaign name.
	 *
	 * @param \WC_Product $product Container product.
	 * @param string      $title   Campaign title.
	 */
	private static function sync_title( \WC_Product $product, $title ) {
		$wanted = self::title( $title );
		if ( $product->get_name() !== $wanted ) {
			$product->set_name( $wanted );
			$product->save();
		}
	}

	/**
	 * Keep the product photo in step with the campaign and save it when it changed.
	 *
	 * @param \WC_Product $product  Container product.
	 * @param array       $campaign Campaign from the repository.
	 */
	private static function sync_image( \WC_Product $product, array $campaign ) {
		if ( self::apply_image( $product, $campaign ) ) {
			$product->save();
		}
	}

	/**
	 * Set the product photo, without saving.
	 *
	 * The photo picked in the builder always wins. Without one, the first product's photo is used, but only
	 * while the product has no photo or still has the one we set, so a photo added in WooCommerce stays.
	 *
	 * @param \WC_Product $product  Container product.
	 * @param array       $campaign Campaign from the repository.
	 * @return bool Whether the product changed.
	 */
	private static function apply_image( \WC_Product $product, array $campaign ) {
		$current  = (int) $product->get_image_id();
		$synced   = (int) $product->get_meta( self::META_IMAGE );
		$picked   = isset( $campaign['config']['image_id'] ) ? (int) $campaign['config']['image_id'] : 0;
		$explicit = $picked > 0 && wp_attachment_is_image( $picked );

		if ( $explicit ) {
			$wanted = $picked;
		} elseif ( 0 === $current || $current === $synced ) {
			$wanted = self::fallback_image_id( $campaign );
		} else {
			return false;
		}

		if ( $wanted === $current && $wanted === $synced ) {
			return false;
		}
		$product->set_image_id( $wanted ? $wanted : '' );
		$product->update_meta_data( self::META_IMAGE, $wanted );
		return true;
	}

	/**
	 * The photo of the first product the box offers.
	 *
	 * @param array $campaign Campaign from the repository.
	 * @return int Attachment id, or 0.
	 */
	private static function fallback_image_id( array $campaign ) {
		$products = isset( $campaign['config']['products'] ) ? $campaign['config']['products'] : array();
		$args     = array(
			'status' => 'publish',
			'limit'  => 1,
			'return' => 'ids',
		);
		$type     = isset( $campaign['config']['type'] ) ? (string) $campaign['config']['type'] : '';
		// A quiz and add-ons don't use the product list: their products are the quiz's fallback
		// picks, and the product pages the add-ons show on, then the suggestions.
		$own = array();
		if ( 'quiz' === $type && ! empty( $campaign['config']['quiz']['fallback'] ) ) {
			$own = (array) $campaign['config']['quiz']['fallback'];
		} elseif ( 'fbt' === $type && isset( $campaign['config']['fbt'] ) ) {
			$fbt = $campaign['config']['fbt'];
			$own = array_merge( (array) ( $fbt['anchors'] ?? array() ), (array) ( $fbt['ids'] ?? array() ) );
		}
		if ( $own ) {
			$args['include'] = array_map( 'absint', array_slice( $own, 0, 20 ) );
			$args['orderby'] = 'post__in';
		} elseif ( ! empty( $products['ids'] ) && 'manual' === $products['source'] ) {
			$args['include'] = array_map( 'absint', array_slice( (array) $products['ids'], 0, 20 ) );
			$args['orderby'] = 'post__in';
		} elseif ( ! empty( $products['term_ids'] ) && 'category' === $products['source'] ) {
			$terms            = get_terms(
				array(
					'taxonomy'   => 'product_cat',
					'include'    => array_map( 'absint', (array) $products['term_ids'] ),
					'fields'     => 'slugs',
					'hide_empty' => false,
				)
			);
			$args['category'] = is_array( $terms ) ? $terms : array();
		} elseif ( ! empty( $products['term_ids'] ) && 'tag' === $products['source'] ) {
			$terms       = get_terms(
				array(
					'taxonomy'   => 'product_tag',
					'include'    => array_map( 'absint', (array) $products['term_ids'] ),
					'fields'     => 'slugs',
					'hide_empty' => false,
				)
			);
			$args['tag'] = is_array( $terms ) ? $terms : array();
		} else {
			return 0;
		}
		// Search by photo: the first matching product that has one.
		$args['limit'] = 20;
		foreach ( (array) wc_get_products( $args ) as $id ) {
			$image = (int) get_post_thumbnail_id( $id );
			if ( $image > 0 ) {
				return $image;
			}
		}
		return 0;
	}

	/**
	 * The product title for a campaign title.
	 *
	 * @param string $title Campaign title.
	 * @return string
	 */
	private static function title( $title ) {
		$title = trim( (string) $title );
		return '' === $title ? __( 'Untitled box', 'productboxes-mix-and-match-box-builder' ) : $title;
	}

	/**
	 * Filter callback for Publisher: make sure the container exists and return its id.
	 *
	 * @param int|\WP_Error|null $result      Value so far.
	 * @param int                $campaign_id Campaign id.
	 * @return int|\WP_Error|null
	 */
	public function filter_ensure( $result, $campaign_id ) {
		if ( null !== $result ) {
			return $result;
		}
		return self::ensure( $campaign_id );
	}

	/**
	 * After any save: keep the title in sync, and give a published campaign without a container one.
	 *
	 * @param int   $campaign_id Campaign id.
	 * @param array $config      Saved config.
	 */
	public function on_campaign_saved( $campaign_id, $config ) {
		if ( ! function_exists( 'wc_get_product' ) ) {
			return;
		}
		$has_container = is_array( $config ) && ! empty( $config['container_product_id'] );
		if ( ! $has_container && 'publish' !== get_post_status( $campaign_id ) ) {
			return;
		}
		self::ensure( $campaign_id );
	}

	/**
	 * A campaign that goes live gets its container, however it was published.
	 *
	 * @param string   $new_status New post status.
	 * @param string   $old_status Old post status.
	 * @param \WP_Post $post       Post.
	 */
	public function on_status_change( $new_status, $old_status, $post ) {
		if ( 'publish' === $new_status && 'publish' !== $old_status && $post instanceof \WP_Post && Post_Type::NAME === $post->post_type && function_exists( 'wc_get_product' ) ) {
			self::ensure( $post->ID );
		}
	}

	/**
	 * Container products can be bought only as part of a box: while our add to cart runs,
	 * or when the cart (or the stored session cart, while it loads) already holds a box line.
	 *
	 * @param bool        $purchasable Value so far.
	 * @param \WC_Product $product     Product.
	 * @return bool
	 */
	public function filter_purchasable( $purchasable, $product ) {
		if ( ! $purchasable || ! self::is_container( $product ) ) {
			return $purchasable;
		}
		return self::$allow || self::cart_has_box( (int) $product->get_id() );
	}

	/**
	 * Whether the cart holds a box line for the container product.
	 *
	 * @param int $product_id Container product id.
	 * @return bool
	 */
	private static function cart_has_box( $product_id ) {
		if ( ! function_exists( 'WC' ) ) {
			return false;
		}
		$lines = array();
		if ( WC()->cart instanceof \WC_Cart ) {
			$lines = array_merge( $lines, (array) WC()->cart->cart_contents );
		}
		// The session cart is read while WooCommerce rebuilds the cart from it.
		if ( WC()->session instanceof \WC_Session ) {
			$lines = array_merge( $lines, (array) WC()->session->get( 'cart', array() ) );
		}
		foreach ( $lines as $line ) {
			if ( is_array( $line ) && isset( $line['mmbb_box'], $line['product_id'] ) && (int) $line['product_id'] === $product_id ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Label containers in the Products list.
	 *
	 * @param string[] $states Post states.
	 * @param \WP_Post $post   Post.
	 * @return string[]
	 */
	public function post_states( $states, $post ) {
		if ( $post instanceof \WP_Post && 'product' === $post->post_type && (int) get_post_meta( $post->ID, self::META, true ) > 0 ) {
			$states['mmbb_container'] = __( 'Box container — managed by ProductBoxes', 'productboxes-mix-and-match-box-builder' );
		}
		return $states;
	}

	/**
	 * Warn on a container's edit screen. Printed inside the form, not as a site-wide notice.
	 *
	 * @param \WP_Post $post Post being edited.
	 */
	public function edit_screen_warning( $post ) {
		if ( ! $post instanceof \WP_Post || 'product' !== $post->post_type || (int) get_post_meta( $post->ID, self::META, true ) < 1 ) {
			return;
		}
		echo '<div class="notice notice-warning inline"><p>';
		echo esc_html__( 'This product carries a ProductBoxes box through the cart. ProductBoxes sets its name and price. Edit the campaign instead of this product.', 'productboxes-mix-and-match-box-builder' );
		echo '</p></div>';
	}
}
