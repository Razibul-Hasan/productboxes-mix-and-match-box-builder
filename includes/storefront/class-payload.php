<?php
/**
 * The data the storefront builder needs: public config, resolved products and cart endpoints.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Storefront;

use MixMax\BoxBuilder\Assets;
use MixMax\BoxBuilder\Cart\Add_To_Cart;
use MixMax\BoxBuilder\Cart\Box_Resolver;
use MixMax\BoxBuilder\Cart\Box_Rules;
use MixMax\BoxBuilder\Cart\Container_Products;
use MixMax\BoxBuilder\Cart\Fbt_Suggestions;
use MixMax\BoxBuilder\Campaigns\Config;
use MixMax\BoxBuilder\Currency;
use MixMax\BoxBuilder\Pricing;
use MixMax\BoxBuilder\Settings\Settings;

defined( 'ABSPATH' ) || exit;

/** Builds the payload for one campaign. Used by the renderer and by the `/preview` REST route. */
final class Payload {
	/** Option holding the catalog generation. Bumping it drops every cached product list. */
	const GENERATION_OPTION = 'mmbb_catalog_generation';

	/** Prefix of the product list transients. */
	const TRANSIENT_PREFIX = 'mmbb_products_';

	/** How long a product list is kept, in seconds. */
	const CACHE_TTL = HOUR_IN_SECONDS;

	/** Most products a campaign offers on the storefront. */
	const MAX_PRODUCTS = 200;

	/**
	 * Drop every cached product list, including lists rebuilt earlier in this request.
	 */
	public static function bust() {
		update_option( self::GENERATION_OPTION, (int) get_option( self::GENERATION_OPTION, 0 ) + 1, false );
	}

	/**
	 * Build the payload.
	 *
	 * @param array $campaign Campaign from the repository.
	 * @param array $args     { preview: bool, view: array, fresh: bool, anchor: int }. `view` holds block or shortcode
	 *                        overrides; `fresh` skips the product cache (for an unsaved draft); `anchor` is the
	 *                        product page of a frequently-bought-together box (worked out when left out).
	 * @return array
	 */
	public static function build( array $campaign, array $args = array() ) {
		$preview  = ! empty( $args['preview'] );
		$view     = isset( $args['view'] ) && is_array( $args['view'] ) ? $args['view'] : array();
		$config   = $campaign['config'];
		$settings = Settings::all();
		$design   = self::design( $config['design'] );
		if ( isset( $view['template'] ) && in_array( $view['template'], Config::DESIGN_TEMPLATES, true ) ) {
			$design['template'] = $view['template'];
		}
		$anchor = 'fbt' === $config['type'] ? ( isset( $args['anchor'] ) ? absint( $args['anchor'] ) : self::fbt_anchor( $config, $view, $preview ) ) : 0;
		$style  = Template_Styles::resolve( $design );
		if ( 'fbt' === $config['type'] ) {
			$style['vars'] = Template_Styles::inline_vars( $style['vars'], $design );
		}
		$colors     = Colors::resolve( $design, Colors::theme_accent() );
		$color_vars = array(
			'accent'      => '--max',
			'button_text' => '--on-max',
			'background'  => '--canvas',
			'surface'     => '--surface',
			'text'        => '--ink',
			'muted'       => '--ink-muted',
			'savings'     => '--max-strong',
		);
		foreach ( $color_vars as $key => $property ) {
			if ( '' !== $design['colors'][ $key ] ) {
				$colors['vars'][ $property ] = $design['colors'][ $key ];
			}
		}
		// An object, so JSON gets {} rather than [] when nothing is overridden.
		$colors['vars'] = (object) $colors['vars'];

		$payload = array(
			'id'        => (int) $campaign['id'],
			'title'     => $campaign['title'],
			'status'    => $campaign['status'],
			'preview'   => $preview,
			'config'    => self::public_config( $config, $design, $anchor ),
			'view'      => self::view( $config, $settings, $view ),
			'colors'    => $colors,
			'styleVars' => (object) $style['vars'],
			'settings'  => array(
				'unlockToast' => ! empty( $settings['unlock_toast'] ),
				'stickers'    => ! empty( $settings['stickers'] ),
				'ctaLabel'    => '' !== (string) $design['cta_label'] ? $design['cta_label'] : (string) $settings['cta_label'],
				'emptyHint'   => (string) $settings['empty_slot_hint'],
			),
			'products'  => self::products( $campaign, $settings, ! empty( $args['fresh'] ), $anchor ),
			'freeGift'  => self::free_gift( $config ),
			'money'     => Assets::get_money_settings(),
			'now'       => gmdate( 'Y-m-d\TH:i:s\Z' ),
		);

		if ( ! $preview ) {
			$endpoints       = Add_To_Cart::endpoints();
			$payload['cart'] = array(
				'nonce'   => wp_create_nonce( Add_To_Cart::NONCE_ACTION ),
				'addUrl'  => $endpoints['add_box'],
				'cartUrl' => wc_get_cart_url(),
			);
			if ( 'quiz' === $config['type'] ) {
				// The quiz result is fetched per set of answers, with its own nonce.
				$payload['cart']['quizResultUrl'] = Quiz_Result::endpoint();
				$payload['cart']['quizNonce']     = wp_create_nonce( Quiz_Result::NONCE_ACTION );
			}
			$payload['edit'] = self::edit_box( $campaign );
			if ( \MixMax\BoxBuilder\Analytics\Collector::enabled() ) {
				$payload['tracking'] = array(
					'url'   => add_query_arg( '_wpnonce', wp_create_nonce( 'wp_rest' ), rest_url( 'mmbb/v1/events' ) ),
					'nonce' => wp_create_nonce( 'mmbb_track' ),
				);
			}
		}

		return $payload;
	}

	/**
	 * The parts of a config a shopper may see.
	 *
	 * @param array $config Campaign config.
	 * @param array $design Design with the nested settings applied.
	 * @param int   $anchor The product page of a frequently-bought-together box.
	 * @return array
	 */
	public static function public_config( array $config, array $design = array(), $anchor = 0 ) {
		$design = $design ? $design : self::design( $config['design'] );
		// The storefront shows and quotes these amounts next to product prices, so they use the shopper's currency.
		return Currency::localize_config(
			array(
				'type'     => $config['type'],
				'box'      => $config['box'],
				'tiers'    => $config['tiers'],
				'sizes'    => $config['sizes'],
				'bundle'   => $config['bundle'],
				'curated'  => self::curated( $config ),
				'fbt'      => array(
					'anchor' => (int) $anchor,
					'max'    => (int) $config['fbt']['max'],
					'title'  => (string) $config['fbt']['title'],
				),
				'quiz'     => self::quiz( $config ),
				'extras'   => $config['extras'],
				'design'   => $design,
				'caps'     => (object) $config['products']['caps'],
				'schedule' => array(
					'end'            => $config['schedule']['end'],
					'countdown_days' => $config['schedule']['countdown_days'],
					'countdown_end'  => $config['schedule']['countdown_end'],
				),
			)
		);
	}

	/**
	 * The product page a frequently-bought-together box is built on.
	 *
	 * On the storefront this is the page's product, and only when the campaign shows there and the
	 * product can be bought. A preview has no product page, so it borrows one of the campaign's pages,
	 * or any product that can be bought.
	 *
	 * @param array $config  Campaign config.
	 * @param array $view    Block or shortcode overrides; `anchor` names the page's product.
	 * @param bool  $preview Whether this is the editor's preview.
	 * @return int Product id, or 0 when the box has no page to show on.
	 */
	public static function fbt_anchor( array $config, array $view, $preview ) {
		$anchor = isset( $view['anchor'] ) ? absint( $view['anchor'] ) : 0;
		if ( $anchor < 1 && function_exists( 'is_product' ) && is_product() ) {
			$anchor = (int) get_queried_object_id();
		}
		if ( ! $preview ) {
			return Fbt_Suggestions::is_valid_anchor( $config, $anchor ) ? $anchor : 0;
		}

		$candidates = array_merge( array( $anchor ), array_map( 'intval', $config['fbt']['anchors'] ) );
		foreach ( $candidates as $id ) {
			if ( $id > 0 && Fbt_Suggestions::is_usable_anchor( $id ) ) {
				return $id;
			}
		}
		// Any in-stock simple product will do, but not a box's own container product: every live box
		// has one, they are the newest products, and none of them can carry add-ons.
		// phpcs:disable WordPress.DB.SlowDBQuery -- Editor preview only, capped at a few rows.
		$fallback = get_posts(
			array(
				'post_type'      => 'product',
				'post_status'    => 'publish',
				'posts_per_page' => 10,
				'fields'         => 'ids',
				'no_found_rows'  => true,
				'tax_query'      => array(
					array(
						'taxonomy' => 'product_type',
						'field'    => 'slug',
						'terms'    => 'simple',
					),
				),
				'meta_query'     => array(
					array(
						'key'   => '_stock_status',
						'value' => 'instock',
					),
					array(
						'key'     => Container_Products::META,
						'compare' => 'NOT EXISTS',
					),
				),
			)
		);
		// phpcs:enable WordPress.DB.SlowDBQuery
		foreach ( $fallback as $id ) {
			if ( Fbt_Suggestions::is_usable_anchor( $id ) ) {
				return (int) $id;
			}
		}
		return 0;
	}

	/**
	 * A curated set's public rules. The set size comes from the same rows the cart
	 * checks, so the storefront never shows a discount the cart won't give.
	 *
	 * @param array $config Campaign config.
	 * @return array { discount_type, value, required: int[] parent ids, set_size }.
	 */
	private static function curated( array $config ) {
		$curated = $config['curated'];
		if ( 'curated' !== $config['type'] ) {
			return array_merge(
				$curated,
				array(
					'required' => array(),
					'set_size' => 0,
				)
			);
		}
		$rows = Box_Resolver::curated_rows( $config );
		return array(
			'discount_type' => $curated['discount_type'],
			'value'         => $curated['value'],
			'required'      => Box_Resolver::curated_required( $config, $rows ),
			'set_size'      => count( $rows ),
		);
	}

	/**
	 * A quiz's public part: the questions a shopper is asked, the size of the result and its discount.
	 * Which products the answers pick, and the pins and the fallback, stay on the server.
	 *
	 * @param array $config Campaign config.
	 * @return array { questions: array[], size, intro, discount_type, value }.
	 */
	private static function quiz( array $config ) {
		$quiz      = $config['quiz'];
		$questions = array();
		if ( 'quiz' === $config['type'] ) {
			foreach ( Config::active_questions( $quiz ) as $question ) {
				$answers = array();
				foreach ( $question['answers'] as $answer ) {
					$answers[] = array(
						'id'    => $answer['id'],
						'label' => $answer['label'],
						'image' => self::answer_image( (int) $answer['image_id'], $answer['label'] ),
					);
				}
				$questions[] = array(
					'id'      => $question['id'],
					'text'    => $question['text'],
					'answers' => $answers,
				);
			}
		}
		return array(
			'questions'     => $questions,
			'size'          => (int) $quiz['size'],
			'intro'         => (string) $quiz['intro'],
			'discount_type' => $quiz['discount_type'],
			'value'         => $quiz['value'],
		);
	}

	/**
	 * The picture of a quiz answer, shaped like a product image.
	 *
	 * @param int    $image_id Attachment id; 0 for none.
	 * @param string $label    Answer label, used when the picture has no alt text.
	 * @return array|null { src, srcset, sizes, alt }.
	 */
	private static function answer_image( $image_id, $label ) {
		if ( $image_id < 1 ) {
			return null;
		}
		$src = wp_get_attachment_image_url( $image_id, 'medium' );
		if ( ! $src ) {
			return null;
		}
		$srcset = wp_get_attachment_image_srcset( $image_id, 'medium' );
		$alt    = trim( (string) get_post_meta( $image_id, '_wp_attachment_image_alt', true ) );
		return array(
			'src'    => $src,
			'srcset' => $srcset ? $srcset : '',
			'sizes'  => '(max-width: 760px) 50vw, 240px',
			'alt'    => '' !== $alt ? $alt : $label,
		);
	}

	/**
	 * The rows of a quiz result, shaped like the builder's products. Each row also carries the product page address.
	 *
	 * @param int[] $ids Product or variation ids, best first.
	 * @return array[]
	 */
	public static function quiz_rows( array $ids ) {
		$settings  = Settings::all();
		$low       = isset( $settings['low_stock'] ) && is_array( $settings['low_stock'] ) ? $settings['low_stock'] : array();
		$threshold = ! empty( $low['enabled'] ) ? max( 1, (int) $low['threshold'] ) : 0;
		$decimal   = wc_get_price_decimals();
		self::prime_caches( $ids );

		$rows = array();
		foreach ( $ids as $id ) {
			$product = wc_get_product( $id );
			if ( ! $product instanceof \WC_Product ) {
				continue;
			}
			$is_variation  = $product->is_type( 'variation' );
			$row           = array(
				'product_id'   => $is_variation ? (int) $product->get_parent_id() : (int) $product->get_id(),
				'variation_id' => $is_variation ? (int) $product->get_id() : 0,
			);
			$shaped        = self::product_row( $product, $row, $threshold, $decimal );
			$shaped['url'] = (string) get_permalink( $row['product_id'] );
			$rows[]        = $shaped;
		}
		return $rows;
	}

	/**
	 * Apply optional nested design settings to the 1.0 storefront contract.
	 *
	 * @param array $design Stored design settings.
	 * @return array
	 */
	private static function design( array $design ) {
		$content = $design['content'];
		if ( '' !== $content['headline'] ) {
			$design['headline'] = $content['headline'];
		}
		if ( '' !== $content['intro'] ) {
			$design['intro'] = $content['intro'];
		}
		if ( '' !== $content['cart_label'] ) {
			$design['cta_label'] = $content['cart_label'];
		}
		$design['show_headline'] = (bool) $content['show_headline'];
		$design['show_intro']    = (bool) $content['show_intro'];
		$design['show_sort']     = ! isset( $content['show_sort'] ) || (bool) $content['show_sort'];
		$design['columns']       = $design['cards']['columns'];
		$design['show_ladder']   = $design['summary']['show_ladder'];
		if ( 'bar' === $design['summary']['position'] ) {
			$design['layout'] = 'bar';
		} elseif ( in_array( $design['summary']['position'], array( 'left', 'right' ), true ) ) {
			$design['layout'] = 'panel';
		}
		return $design;
	}

	/**
	 * The free gift shoppers can earn, or null when it is off, gone or sold out.
	 *
	 * @param array $config Campaign config.
	 * @return array|null { name, image, minItems }.
	 */
	public static function free_gift( array $config ) {
		$gift = $config['extras']['free_gift'];
		if ( empty( $gift['enabled'] ) || $gift['product_id'] < 1 ) {
			return null;
		}
		$product = wc_get_product( (int) $gift['product_id'] );
		$row     = array(
			'product_id'   => (int) $gift['product_id'],
			'variation_id' => 0,
		);
		if ( ! $product instanceof \WC_Product || ! Box_Resolver::is_offerable( $product, $row ) || ! $product->is_in_stock() ) {
			return null;
		}
		$shaped = self::product_row( $product, $row, 0, wc_get_price_decimals() );
		return array(
			'name'     => $shaped['name'],
			'image'    => $shaped['image'],
			'minItems' => (int) $gift['min_items'],
		);
	}

	/**
	 * Layout, columns and hero: the block or shortcode wins, then the campaign design, then the settings.
	 *
	 * @param array $config   Campaign config.
	 * @param array $settings Plugin settings.
	 * @param array $view     Overrides: layout, columns, show_hero.
	 * @return array { layout: string, columns: int, showHero: bool }.
	 */
	public static function view( array $config, array $settings, array $view ) {
		$design = $config['design'];

		$layout = isset( $view['layout'] ) ? $view['layout'] : 'default';
		if ( ! in_array( $layout, array( 'panel', 'bar', 'both' ), true ) ) {
			$layout = $design['layout'];
		}
		if ( ! in_array( $layout, array( 'panel', 'bar', 'both' ), true ) ) {
			$layout = in_array( $settings['summary_layout'], array( 'panel', 'bar', 'both' ), true ) ? $settings['summary_layout'] : 'both';
		}

		$columns = isset( $view['columns'] ) ? (int) $view['columns'] : 0;
		if ( ! in_array( $columns, array( 3, 4, 5 ), true ) ) {
			$columns = (int) $design['columns'];
		}
		if ( ! in_array( $columns, array( 3, 4, 5 ), true ) ) {
			$columns = (int) $settings['columns'];
		}

		$show_hero = ! empty( $design['show_hero'] );
		if ( isset( $view['show_hero'] ) && false === $view['show_hero'] ) {
			$show_hero = false;
		}

		return array(
			'layout'   => $layout,
			'columns'  => $columns,
			'showHero' => $show_hero,
		);
	}

	/**
	 * The campaign's products, resolved and cached.
	 *
	 * @param array $campaign Campaign from the repository.
	 * @param array $settings Plugin settings.
	 * @param bool  $fresh    Skip the cache: an unsaved draft's products differ from the saved list.
	 * @param int   $anchor   The product page of a frequently-bought-together box. The list differs per page.
	 * @return array[]
	 */
	public static function products( array $campaign, array $settings, $fresh = false, $anchor = 0 ) {
		$low       = isset( $settings['low_stock'] ) && is_array( $settings['low_stock'] ) ? $settings['low_stock'] : array();
		$threshold = ! empty( $low['enabled'] ) ? max( 1, (int) $low['threshold'] ) : 0;
		$anchor    = 'fbt' === $campaign['config']['type'] ? (int) $anchor : 0;
		if ( $fresh ) {
			return self::resolve_products( $campaign['config'], $threshold, $anchor );
		}

		$key = self::TRANSIENT_PREFIX . (int) $campaign['id'] . '_' . (int) get_option( self::GENERATION_OPTION, 0 );
		if ( 'fbt' === $campaign['config']['type'] ) {
			// One list per product page: a page's suggestions must never be shown on another.
			$key .= '_a' . $anchor;
		}

		/**
		 * Extra text that makes the cached product list specific to the visitor, such as
		 * their currency. Product prices are cached in the list, so two visitors who see
		 * different prices must not share it. Return an empty string to share the list.
		 *
		 * @param string $context Empty by default.
		 */
		$context = apply_filters( 'mmbb_products_cache_context', '' );
		if ( is_string( $context ) && '' !== $context ) {
			$key .= '_' . substr( md5( $context ), 0, 10 );
		}
		$cached = get_transient( $key );
		if ( is_array( $cached ) ) {
			return $cached;
		}

		$products = self::resolve_products( $campaign['config'], $threshold, $anchor );
		set_transient( $key, $products, self::CACHE_TTL );
		return $products;
	}

	/**
	 * How many of the box's published products have no price. WooCommerce does not sell a
	 * product without a price, so the box leaves them out (see Box_Resolver::is_offerable()).
	 * Only store managers see the count. It is cached like the product list, per campaign and
	 * catalog generation, so bust() drops it too.
	 *
	 * @param array $config      Campaign config.
	 * @param int   $campaign_id Campaign id, for the cache key.
	 * @return int
	 */
	public static function unpriced_count( array $config, $campaign_id ) {
		$key    = self::TRANSIENT_PREFIX . 'unpriced_' . (int) $campaign_id . '_' . (int) get_option( self::GENERATION_OPTION, 0 );
		$cached = get_transient( $key );
		if ( is_numeric( $cached ) ) {
			return (int) $cached;
		}

		$ids = array_slice( Box_Resolver::allowed_ids( $config, self::MAX_PRODUCTS * 2 ), 0, self::MAX_PRODUCTS );
		self::prime_caches( $ids );
		$count = 0;
		foreach ( $ids as $id ) {
			$product = wc_get_product( $id );
			if ( $product instanceof \WC_Product && 'publish' === $product->get_status() && '' === (string) $product->get_price() && ! $product->is_purchasable() && ! Container_Products::is_container( $product ) ) {
				++$count;
			}
		}
		set_transient( $key, $count, self::CACHE_TTL );
		return $count;
	}

	/**
	 * Resolve products from WooCommerce.
	 *
	 * @param array $config    Campaign config.
	 * @param int   $threshold Low stock threshold; 0 hides stock counts.
	 * @param int   $anchor    The product page of a frequently-bought-together box.
	 * @return array[]
	 */
	private static function resolve_products( array $config, $threshold, $anchor = 0 ) {
		if ( 'fbt' === $config['type'] ) {
			return self::resolve_fbt_products( $config, $threshold, $anchor );
		}
		if ( 'quiz' === $config['type'] ) {
			// A quiz has no list to browse: its products are the answers' result (see Quiz_Result).
			return array();
		}
		// Twice the cap leaves room for products that turn out not to be offerable.
		$ids     = Box_Resolver::allowed_ids( $config, self::MAX_PRODUCTS * 2 );
		$ranked  = array();
		$decimal = wc_get_price_decimals();
		self::prime_caches( $ids );

		foreach ( $ids as $position => $id ) {
			if ( count( $ranked ) >= self::MAX_PRODUCTS ) {
				break;
			}
			$product = wc_get_product( $id );
			if ( ! $product instanceof \WC_Product ) {
				continue;
			}
			$is_variation = $product->is_type( 'variation' );
			$row          = array(
				'product_id'   => $is_variation ? (int) $product->get_parent_id() : (int) $product->get_id(),
				'variation_id' => $is_variation ? (int) $product->get_id() : 0,
			);
			if ( ! Box_Resolver::is_offerable( $product, $row ) ) {
				continue;
			}
			$sales_source = $is_variation ? wc_get_product( $product->get_parent_id() ) : $product;
			$ranked[]     = array(
				'row'      => self::product_row( $product, $row, $threshold, $decimal ),
				'position' => $position,
				'sales'    => $sales_source instanceof \WC_Product ? (int) $sales_source->get_total_sales() : 0,
				'newest'   => (int) $product->get_id(),
			);
		}

		self::sort( $ranked, $config['products']['order'] );

		$products = array();
		foreach ( $ranked as $entry ) {
			$products[] = $entry['row'];
		}
		return $products;
	}

	/**
	 * The products of a frequently-bought-together box: the page's own product first, then its suggestions.
	 *
	 * @param array $config    Campaign config.
	 * @param int   $threshold Low stock threshold; 0 hides stock counts.
	 * @param int   $anchor    The product page.
	 * @return array[]
	 */
	private static function resolve_fbt_products( array $config, $threshold, $anchor ) {
		if ( $anchor < 1 ) {
			return array();
		}
		$ids     = array_merge( array( $anchor ), Fbt_Suggestions::suggestions( $config, $anchor ) );
		$decimal = wc_get_price_decimals();
		self::prime_caches( $ids );

		$products = array();
		foreach ( $ids as $id ) {
			$product = wc_get_product( $id );
			if ( ! $product instanceof \WC_Product ) {
				continue;
			}
			$is_variation = $product->is_type( 'variation' );
			$row          = array(
				'product_id'   => $is_variation ? (int) $product->get_parent_id() : (int) $product->get_id(),
				'variation_id' => $is_variation ? (int) $product->get_id() : 0,
			);
			$shaped       = self::product_row( $product, $row, $threshold, $decimal );
			// The storefront links a suggestion's name to its page. Only these boxes carry the address.
			$shaped['url'] = (string) get_permalink( $row['product_id'] );
			$products[]    = $shaped;
		}
		return $products;
	}

	/**
	 * Load posts, meta, terms, parents and thumbnails in bulk so the loop below makes no per-product queries.
	 *
	 * @param int[] $ids Product and variation ids, in campaign order.
	 */
	private static function prime_caches( array $ids ) {
		$ids = array_slice( $ids, 0, self::MAX_PRODUCTS );
		if ( empty( $ids ) ) {
			return;
		}
		_prime_post_caches( $ids, true, true );

		$related = array();
		foreach ( $ids as $id ) {
			$post = get_post( $id );
			if ( $post instanceof \WP_Post && $post->post_parent ) {
				$related[] = (int) $post->post_parent;
			}
		}
		if ( $related ) {
			_prime_post_caches( array_unique( $related ), true, true );
		}

		$thumbs = array();
		foreach ( array_merge( $ids, $related ) as $id ) {
			$thumb = (int) get_post_meta( $id, '_thumbnail_id', true );
			if ( $thumb ) {
				$thumbs[] = $thumb;
			}
		}
		if ( $thumbs ) {
			_prime_post_caches( array_unique( $thumbs ), false, true );
		}
	}

	/**
	 * Order ranked entries by the campaign's product order. The sort is stable: ties keep their position.
	 *
	 * @param array  $ranked Ranked entries, sorted in place.
	 * @param string $order  manual, bestselling, price or newest.
	 */
	private static function sort( array &$ranked, $order ) {
		if ( 'manual' === $order ) {
			return;
		}
		usort(
			$ranked,
			static function ( $a, $b ) use ( $order ) {
				if ( 'bestselling' === $order ) {
					$cmp = $b['sales'] <=> $a['sales'];
				} elseif ( 'price' === $order ) {
					$cmp = $a['row']['price'] <=> $b['row']['price'];
				} else {
					$cmp = $b['newest'] <=> $a['newest'];
				}
				return 0 !== $cmp ? $cmp : $a['position'] <=> $b['position'];
			}
		);
	}

	/**
	 * Shape one product for the builder.
	 *
	 * @param \WC_Product $product   Product or variation.
	 * @param array       $row       { product_id, variation_id }.
	 * @param int         $threshold Low stock threshold; 0 hides stock counts.
	 * @param int         $decimals  Price decimals.
	 * @return array
	 */
	public static function product_row( \WC_Product $product, array $row, $threshold, $decimals ) {
		$is_variation = $row['variation_id'] > 0;
		$parent       = $is_variation ? wc_get_product( $product->get_parent_id() ) : null;
		$source       = $parent instanceof \WC_Product ? $parent : $product;

		$image_id = $product->get_image_id();
		if ( ! $image_id && $parent instanceof \WC_Product ) {
			$image_id = $parent->get_image_id();
		}
		$image = null;
		if ( $image_id ) {
			$src = wp_get_attachment_image_url( $image_id, 'woocommerce_thumbnail' );
			if ( $src ) {
				$srcset = wp_get_attachment_image_srcset( $image_id, 'woocommerce_thumbnail' );
				$image  = array(
					'src'    => $src,
					'srcset' => $srcset ? $srcset : '',
					'sizes'  => '(max-width: 760px) 50vw, 25vw',
					'alt'    => html_entity_decode( $product->get_name(), ENT_QUOTES, 'UTF-8' ),
				);
			}
		}

		$categories = array();
		foreach ( $source->get_category_ids() as $term_id ) {
			$term = get_term( $term_id, 'product_cat' );
			if ( $term instanceof \WP_Term ) {
				$categories[] = array(
					'id'   => (int) $term->term_id,
					'name' => html_entity_decode( $term->name, ENT_QUOTES, 'UTF-8' ),
				);
			}
		}

		$price   = Pricing::to_minor( $product->get_price(), $decimals );
		$regular = Pricing::to_minor( $product->get_regular_price(), $decimals );

		$stock = null;
		if ( ! $product->is_in_stock() ) {
			$stock = 0;
		} elseif ( $threshold > 0 && $product->managing_stock() ) {
			$left = $product->get_stock_quantity();
			if ( is_numeric( $left ) && (int) $left <= $threshold ) {
				$stock = max( 0, (int) $left );
			}
		}

		$compare_at = $product->is_on_sale() && $regular > $price ? $regular : 0;
		$badge      = null;
		if ( $compare_at > 0 ) {
			$badge = sprintf(
				/* translators: %d: Percentage taken off the regular price. */
				__( '-%d%%', 'productboxes-mix-and-match-box-builder' ),
				(int) round( ( $compare_at - $price ) / $compare_at * 100 )
			);
		}

		return array(
			'id'           => Box_Rules::key( $row['product_id'], $row['variation_id'] ),
			'product_id'   => $row['product_id'],
			'variation_id' => $row['variation_id'],
			'name'         => html_entity_decode( $source->get_name(), ENT_QUOTES, 'UTF-8' ),
			'meta'         => self::meta_line( $product, $source ),
			'price'        => $price,
			'compare_at'   => $compare_at,
			'stock'        => $stock,
			'image'        => $image,
			'categories'   => $categories,
			'badge'        => $badge,
		);
	}

	/**
	 * A short line under the name: the variation's options, or the first category.
	 *
	 * @param \WC_Product $product Product or variation.
	 * @param \WC_Product $source  The parent for a variation, otherwise the product.
	 * @return string
	 */
	private static function meta_line( \WC_Product $product, \WC_Product $source ) {
		if ( $product->is_type( 'variation' ) ) {
			$summary = wc_get_formatted_variation( $product, true, false );
			return html_entity_decode( wp_strip_all_tags( $summary ), ENT_QUOTES, 'UTF-8' );
		}
		foreach ( $source->get_category_ids() as $term_id ) {
			$term = get_term( $term_id, 'product_cat' );
			if ( $term instanceof \WP_Term ) {
				return html_entity_decode( $term->name, ENT_QUOTES, 'UTF-8' );
			}
		}
		return '';
	}

	/**
	 * The box being edited from the cart (`?mmbb_edit={cart item key}`), when it belongs to this campaign.
	 *
	 * @param array $campaign Campaign from the repository.
	 * @return array|null { key, items, size, gift } or null.
	 */
	public static function edit_box( array $campaign ) {
		if ( ! isset( $_GET['mmbb_edit'], $_GET['mmbb_edit_nonce'] ) || ! wp_verify_nonce( sanitize_key( wp_unslash( $_GET['mmbb_edit_nonce'] ) ), Add_To_Cart::EDIT_NONCE_ACTION ) ) {
			return null;
		}
		$key = sanitize_key( wp_unslash( $_GET['mmbb_edit'] ) );
		if ( '' === $key || ! function_exists( 'WC' ) || ! WC()->cart instanceof \WC_Cart ) {
			return null;
		}
		$line = WC()->cart->get_cart_item( $key );
		if ( empty( $line['mmbb_box'] ) || ! is_array( $line['mmbb_box'] ) || (int) $line['mmbb_box']['campaign_id'] !== (int) $campaign['id'] ) {
			return null;
		}

		$box   = $line['mmbb_box'];
		$items = array();
		foreach ( (array) $box['items'] as $item ) {
			$items[] = array(
				'id'  => Box_Rules::key( (int) $item['product_id'], (int) $item['variation_id'] ),
				'qty' => (int) $item['qty'],
			);
		}
		$gift = isset( $box['gift'] ) && is_array( $box['gift'] ) ? $box['gift'] : array();

		return array(
			'key'   => $key,
			'items' => $items,
			'size'  => isset( $box['size'] ) ? (int) $box['size'] : 0,
			'gift'  => array(
				'enabled'     => ! empty( $gift['enabled'] ),
				'message'     => isset( $gift['message'] ) ? (string) $gift['message'] : '',
				'to'          => isset( $gift['to'] ) ? (string) $gift['to'] : '',
				'from'        => isset( $gift['from'] ) ? (string) $gift['from'] : '',
				'hide_prices' => ! empty( $gift['hide_prices'] ),
			),
		);
	}
}
