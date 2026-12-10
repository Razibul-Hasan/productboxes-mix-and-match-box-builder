<?php
/**
 * The campaign config schema: defaults, sanitizing and validating. Pure PHP.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Campaigns;

use MixMax\BoxBuilder\Storefront\Colors;

defined( 'ABSPATH' ) || exit;

/**
 * One schema for sanitizing, validating and describing a campaign config.
 *
 * Money values (fixed amounts, box prices, fees) are store-currency numbers.
 */
final class Config {
	const TYPES            = array( 'tiered', 'fixed', 'bundle', 'curated', 'fbt', 'quiz' );
	const DISCOUNT_TYPES   = array( 'percent', 'fixed_amount', 'box_price' );
	const SIZE_TAGS        = array( '', 'popular', 'best_value' );
	const SOURCES          = array( 'manual', 'category', 'tag' );
	const ORDERS           = array( 'manual', 'bestselling', 'price', 'newest' );
	const LAYOUTS          = array( 'default', 'panel', 'bar', 'both' );
	const COLUMNS          = array( 0, 3, 4, 5 );
	const ACCENTS          = array( 'max', 'theme', 'custom' );
	const THEMES           = array( 'light', 'dark', 'custom' );
	const LADDERS          = array( 'default', 'custom' );
	const COUNTDOWNS       = array( 'default', 'custom' );
	const FLOWS            = array( 'page', 'steps' );
	const FBT_SOURCES      = array( 'auto', 'manual' );
	const FBT_POSITIONS    = array( 'after', 'before' );
	const QUIZ_DISCOUNTS   = array( 'percent', 'fixed_amount' );
	const DESIGN_TEMPLATES = array( 'spotlight', 'clean', 'steps', 'gift', 'bold', 'pastel', 'editorial', 'night', 'split', 'compact' );
	const DESIGN_FONTS     = array( '', 'theme', 'bricolage-grotesque', 'inter-tight', 'plus-jakarta-sans', 'fraunces', 'dm-sans', 'outfit', 'inter', 'space-grotesk', 'figtree', 'system' );
	/** Discount ladder colours: the top step, the next step to unlock and the other steps. */
	const LADDER_COLORS = array( 'ladder_top', 'ladder_top_text', 'ladder_near', 'ladder_near_text', 'ladder_base', 'ladder_base_text' );

	const MAX_CAPACITY       = 48;
	const MAX_TIERS          = 6;
	const MAX_PERCENT        = 90;
	const MAX_PRODUCTS       = 200;
	const MAX_TERMS          = 50;
	const MAX_COUNTDOWN_DAYS = 30;
	const MIN_FBT_MAX        = 2;
	const MAX_FBT_MAX        = 4;
	const FBT_TITLE_LENGTH   = 80;

	/** Limits of a preference quiz. */
	const QUIZ_MAX_QUESTIONS = 5;
	const QUIZ_MAX_ANSWERS   = 6;
	const QUIZ_MAX_SIZE      = 6;
	const QUIZ_MAX_TERMS     = 20;
	const QUIZ_MAX_FALLBACK  = 20;
	const QUIZ_MAX_PINS      = 20;
	const QUIZ_ID_LENGTH     = 20;
	const QUIZ_TEXT_LENGTH   = 160;
	const QUIZ_LABEL_LENGTH  = 60;

	/** Maximum lengths of the free-text fields. */
	const LENGTHS = array(
		'headline'  => 80,
		'intro'     => 240,
		'sticker'   => 24,
		'cta_label' => 32,
	);

	/**
	 * Default config for a blank campaign.
	 *
	 * @return array
	 */
	public static function defaults() {
		return array(
			'type'                 => 'tiered',
			'box'                  => array(
				'capacity'         => 12,
				'min_items'        => 1,
				'allow_duplicates' => true,
				'max_per_product'  => 12,
				'hide_sold_out'    => false,
				'allow_coupons'    => false,
			),
			'tiers'                => array(),
			'sizes'                => array(),
			'bundle'               => array(
				'qty'   => 3,
				'price' => 0,
			),
			// Curated set: the discount for taking every item, and the items that can't be switched off.
			'curated'              => array(
				'discount_type' => 'percent',
				'value'         => 10,
				'required'      => array(),
			),
			// Frequently bought together: the product pages it shows on, and where its suggestions come from.
			'fbt'                  => array(
				'anchors'  => array(),
				'source'   => 'auto',
				'ids'      => array(),
				'max'      => 3,
				'position' => 'after',
				'title'    => '',
			),
			// Preference quiz: questions whose answers pick the products of one recommended set.
			'quiz'                 => array(
				'questions'     => array(),
				'size'          => 3,
				'fallback'      => array(),
				'pins'          => array(),
				'discount_type' => 'percent',
				'value'         => 10,
				'intro'         => '',
			),
			'products'             => array(
				'source'   => 'manual',
				'ids'      => array(),
				'term_ids' => array(),
				'order'    => 'manual',
				'caps'     => array(),
			),
			'schedule'             => array(
				'start'          => null,
				'end'            => null,
				'countdown_days' => 0,
				'countdown_end'  => null,
			),
			'extras'               => array(
				'gift_message' => false,
				// Asked with the gift message: who the gift is to and from, and a no-prices packing slip.
				'gift_note'    => array(
					'names'       => false,
					'hide_prices' => false,
				),
				'gift_wrap'    => array(
					'enabled' => false,
					'fee'     => 0,
				),
				'free_gift'    => array(
					'enabled'    => false,
					'product_id' => 0,
					'min_items'  => 12,
				),
			),
			'design'               => array(
				'layout'           => 'default',
				'columns'          => 0,
				'headline'         => '',
				'intro'            => '',
				'sticker'          => '',
				'cta_label'        => '',
				'show_hero'        => true,
				'show_ladder'      => true,
				'show_stickers'    => true,
				'accent'           => 'max',
				'accent_color'     => '#f04e12',
				'theme'            => 'light',
				'theme_canvas'     => '#f5f5f2',
				'theme_surface'    => '#ffffff',
				'ladder'           => 'default',
				'ladder_top'       => '#f04e12',
				'ladder_top_text'  => '#141414',
				'ladder_near'      => '#ffd23f',
				'ladder_near_text' => '#141414',
				'ladder_base'      => '#ffffff',
				'ladder_base_text' => '#141414',
				'countdown'        => 'default',
				'countdown_bg'     => '#ffd23f',
				'countdown_text'   => '#141414',
				'template'         => 'spotlight',
				// page: everything on one page. steps: box, gifts, note and review, one step at a time.
				'flow'             => 'page',
				'sync_theme'       => false,
				'colors'           => array_fill_keys( array( 'accent', 'button_text', 'background', 'surface', 'text', 'muted', 'savings' ), '' ),
				'typography'       => array(
					'heading_font'     => '',
					'body_font'        => '',
					'heading_size'     => 68,
					'heading_weight'   => 800,
					'button_uppercase' => false,
				),
				'buttons'          => array(
					'style'  => 'fill',
					'size'   => 'm',
					'radius' => 22,
				),
				'cards'            => array(
					'columns'            => 3,
					'image_ratio'        => '1/1',
					'image_fit'          => 'cover',
					'radius'             => 18,
					'shadow'             => 'none',
					'show_compare_price' => true,
					'show_sale_badge'    => true,
				),
				'summary'          => array(
					'position'    => 'right',
					'progress'    => 'bar',
					'slots'       => 'photos',
					'show_ladder' => true,
				),
				'spacing'          => array(
					'width'   => 'wide',
					'padding' => array(
						'top'    => '56px',
						'right'  => '64px',
						'bottom' => '56px',
						'left'   => '64px',
					),
				),
				'advanced'         => array(
					'css_class'  => '',
					'custom_css' => '',
				),
				'content'          => array(
					'show_headline' => true,
					'headline'      => '',
					'show_intro'    => true,
					'intro'         => '',
					'add_label'     => '',
					'cart_label'    => '',
					'show_sort'     => true,
				),
			),
			'placement'            => array(
				'page_id' => 0,
			),
			'container_product_id' => 0,
			'image_id'             => 0,
		);
	}

	/**
	 * Sanitize raw input onto a base config. Always returns a complete, valid-shaped config.
	 *
	 * Keys missing from the input keep the base value, so a partial config can be
	 * merged for autosave. Lists (tiers, sizes, ids) are replaced as a whole.
	 *
	 * @param mixed      $input Raw input, usually decoded JSON.
	 * @param array|null $base  A sanitized config to merge onto. Defaults to defaults().
	 * @return array
	 */
	public static function sanitize( $input, $base = null ) {
		$defaults = self::defaults();
		// A supplied base (for example a stored config) is re-clamped against the defaults first.
		$base = null === $base ? $defaults : self::apply( $base, $defaults );
		return self::apply( $input, $base );
	}

	/**
	 * Apply input onto a trusted, complete base.
	 *
	 * @param mixed $input Raw input.
	 * @param array $base  Complete base config.
	 * @return array
	 */
	private static function apply( $input, array $base ) {
		$input = is_array( $input ) ? $input : array();
		$out   = $base;

		if ( isset( $input['type'] ) ) {
			$out['type'] = self::enum( $input['type'], self::TYPES, $base['type'] );
		}

		$out['box'] = self::sanitize_box( self::section( $input, 'box' ), $base['box'] );
		$capacity   = $out['box']['capacity'];

		if ( array_key_exists( 'tiers', $input ) ) {
			$out['tiers'] = self::sanitize_steps( $input['tiers'], $capacity, false );
		} else {
			$out['tiers'] = self::sanitize_steps( $base['tiers'], $capacity, false );
		}
		if ( array_key_exists( 'sizes', $input ) ) {
			$out['sizes'] = self::sanitize_steps( $input['sizes'], $capacity, true );
		} else {
			$out['sizes'] = self::sanitize_steps( $base['sizes'], $capacity, true );
		}

		$bundle        = self::section( $input, 'bundle' );
		$out['bundle'] = array(
			'qty'   => self::clamp_int( self::pick( $bundle, 'qty', $base['bundle']['qty'] ), 1, $capacity ),
			'price' => self::money( self::pick( $bundle, 'price', $base['bundle']['price'] ) ),
		);

		$out['products']  = self::sanitize_products( self::section( $input, 'products' ), $base['products'], $capacity );
		$out['curated']   = self::sanitize_curated( self::section( $input, 'curated' ), $base['curated'], $out['products']['ids'] );
		$out['fbt']       = self::sanitize_fbt( self::section( $input, 'fbt' ), $base['fbt'] );
		$out['quiz']      = self::sanitize_quiz( self::section( $input, 'quiz' ), $base['quiz'] );
		$out['schedule']  = self::sanitize_schedule( self::section( $input, 'schedule' ), $base['schedule'] );
		$out['extras']    = self::sanitize_extras( self::section( $input, 'extras' ), $base['extras'], $capacity );
		$out['design']    = self::sanitize_design( self::section( $input, 'design' ), $base['design'] );
		$placement        = self::section( $input, 'placement' );
		$out['placement'] = array(
			'page_id' => max( 0, (int) self::pick( $placement, 'page_id', $base['placement']['page_id'] ) ),
		);

		if ( isset( $input['image_id'] ) ) {
			$image_id        = max( 0, (int) $input['image_id'] );
			$out['image_id'] = $image_id && wp_attachment_is_image( $image_id ) ? $image_id : 0;
		}

		if ( isset( $input['container_product_id'] ) ) {
			$out['container_product_id'] = max( 0, (int) $input['container_product_id'] );
		}

		return $out;
	}

	/**
	 * Check a sanitized config is complete enough to go live.
	 *
	 * @param array $config Sanitized config.
	 * @return array[] List of { path, code }. Empty when valid.
	 */
	public static function validate( array $config ) {
		$errors = array();
		$add    = static function ( $path, $code ) use ( &$errors ) {
			$errors[] = array(
				'path' => $path,
				'code' => $code,
			);
		};

		$capacity = $config['box']['capacity'];
		if ( 'tiered' === $config['type'] ) {
			if ( empty( $config['tiers'] ) ) {
				$add( 'tiers', 'tiers_required' );
			}
			if ( $config['box']['min_items'] > $capacity ) {
				$add( 'box.min_items', 'min_over_capacity' );
			}
		} elseif ( 'fixed' === $config['type'] ) {
			if ( empty( $config['sizes'] ) ) {
				$add( 'sizes', 'sizes_required' );
			}
		} elseif ( 'curated' === $config['type'] ) {
			if ( $config['curated']['value'] <= 0 ) {
				$add( 'curated.value', 'discount_required' );
			}
			if ( 'manual' !== $config['products']['source'] ) {
				$add( 'products.source', 'curated_manual_only' );
			}
		} elseif ( 'fbt' === $config['type'] ) {
			if ( empty( $config['fbt']['anchors'] ) ) {
				$add( 'fbt.anchors', 'fbt_no_anchor' );
			}
			if ( 'manual' === $config['fbt']['source'] && empty( $config['fbt']['ids'] ) ) {
				$add( 'fbt.ids', 'fbt_no_suggestions' );
			}
			if ( empty( $config['tiers'] ) ) {
				$add( 'tiers', 'tiers_required' );
			}
		} elseif ( 'quiz' === $config['type'] ) {
			foreach ( self::validate_quiz( $config['quiz'] ) as $error ) {
				$add( $error[0], $error[1] );
			}
		} elseif ( $config['bundle']['price'] <= 0 ) {
			$add( 'bundle.price', 'price_required' );
		}

		$steps = 'fixed' === $config['type'] ? $config['sizes'] : $config['tiers'];
		$path  = 'fixed' === $config['type'] ? 'sizes' : 'tiers';
		if ( in_array( $config['type'], array( 'tiered', 'fixed', 'fbt' ), true ) ) {
			$seen = 0;
			foreach ( $steps as $index => $step ) {
				if ( $step['qty'] <= $seen ) {
					$add( $path . '.' . $index . '.qty', 'qty_not_ascending' );
				}
				$seen = $step['qty'];
				if ( $step['qty'] > $capacity ) {
					$add( $path . '.' . $index . '.qty', 'qty_over_capacity' );
				}
				if ( 'percent' === $step['discount_type'] && $step['value'] > self::MAX_PERCENT ) {
					$add( $path . '.' . $index . '.value', 'percent_too_high' );
				}
			}
		}

		// A frequently-bought-together box takes its products from the product page, and a quiz from its answers, so the product list is unused.
		$products = $config['products'];
		if ( in_array( $config['type'], array( 'fbt', 'quiz' ), true ) ) {
			$products['source'] = '';
		}
		if ( 'manual' === $products['source'] && empty( $products['ids'] ) ) {
			$add( 'products.ids', 'products_required' );
		} elseif ( 'manual' === $products['source'] && self::needed_items( $config ) > self::reachable_items( $config ) ) {
			$add( 'box.allow_duplicates', 'not_enough_products' );
		} elseif ( '' !== $products['source'] && 'manual' !== $products['source'] && empty( $products['term_ids'] ) ) {
			$add( 'products.term_ids', 'terms_required' );
		}

		$free_gift = $config['extras']['free_gift'];
		if ( $free_gift['enabled'] && $free_gift['product_id'] < 1 ) {
			$add( 'extras.free_gift.product_id', 'gift_product_required' );
		}

		$schedule = $config['schedule'];
		if ( null !== $schedule['start'] && null !== $schedule['end'] && $schedule['end'] <= $schedule['start'] ) {
			$add( 'schedule.end', 'end_before_start' );
		}
		// Always on: the countdown needs its own time to count to.
		if ( $schedule['countdown_days'] > 0 && null === $schedule['start'] && null === $schedule['end'] && null === $schedule['countdown_end'] ) {
			$add( 'schedule.countdown_end', 'countdown_end_required' );
		}

		return $errors;
	}

	/**
	 * What stops a quiz going live.
	 *
	 * @param array $quiz Sanitized quiz section.
	 * @return array[] List of { path, code }.
	 */
	private static function validate_quiz( array $quiz ) {
		$errors = array();
		if ( empty( self::active_questions( $quiz ) ) ) {
			$errors[] = array( 'quiz.questions', 'quiz_no_questions' );
		}
		foreach ( $quiz['questions'] as $qi => $question ) {
			foreach ( $question['answers'] as $ai => $answer ) {
				if ( '' === $answer['label'] ) {
					$errors[] = array( 'quiz.questions.' . $qi . '.answers.' . $ai . '.label', 'quiz_answer_label' );
				}
			}
		}
		if ( $quiz['value'] <= 0 ) {
			$errors[] = array( 'quiz.value', 'discount_required' );
		}
		return $errors;
	}

	/**
	 * The questions a shopper is asked: those with a text and at least two labelled answers.
	 * Answers without a label are left out. The cart and the storefront both use this list.
	 *
	 * @param array $quiz Sanitized quiz section.
	 * @return array[] Questions, re-indexed.
	 */
	public static function active_questions( array $quiz ) {
		$active = array();
		foreach ( $quiz['questions'] as $question ) {
			$answers = array();
			foreach ( $question['answers'] as $answer ) {
				if ( '' !== $answer['label'] ) {
					$answers[] = $answer;
				}
			}
			if ( '' !== $question['text'] && count( $answers ) >= 2 ) {
				$question['answers'] = $answers;
				$active[]            = $question;
			}
		}
		return $active;
	}

	/**
	 * The most items a shopper must pick: the largest size, the tiered minimum, or the bundle.
	 *
	 * @param array $config Sanitized config.
	 * @return int
	 */
	private static function needed_items( array $config ) {
		if ( 'fixed' === $config['type'] ) {
			$sizes = array_column( $config['sizes'], 'qty' );
			return $sizes ? (int) max( $sizes ) : 0;
		}
		if ( 'tiered' === $config['type'] ) {
			return (int) $config['box']['min_items'];
		}
		if ( 'curated' === $config['type'] ) {
			// A set is at least two items; each is taken once.
			return 2;
		}
		return (int) $config['bundle']['qty'];
	}

	/**
	 * The most items a hand-picked product list can supply. Per-product caps are left
	 * out, so this only flags boxes that can never be filled.
	 *
	 * @param array $config Sanitized config.
	 * @return int
	 */
	private static function reachable_items( array $config ) {
		$count = count( array_unique( array_map( 'intval', $config['products']['ids'] ) ) );
		if ( 'curated' === $config['type'] ) {
			return $count;
		}
		return $config['box']['allow_duplicates'] ? $count * max( 1, (int) $config['box']['max_per_product'] ) : $count;
	}

	/**
	 * Parse a stored ISO 8601 UTC string to a timestamp.
	 *
	 * @param string|null $value Normalized value from the config.
	 * @return int|null
	 */
	public static function timestamp( $value ) {
		if ( ! is_string( $value ) || '' === $value ) {
			return null;
		}
		try {
			$date = new \DateTimeImmutable( $value, new \DateTimeZone( 'UTC' ) );
		} catch ( \Exception $e ) {
			return null;
		}
		return $date->getTimestamp();
	}

	/**
	 * Sanitize the box rules.
	 *
	 * @param array $in   Input section.
	 * @param array $base Base section.
	 * @return array
	 */
	private static function sanitize_box( array $in, array $base ) {
		$capacity = self::clamp_int( self::pick( $in, 'capacity', $base['capacity'] ), 1, self::MAX_CAPACITY );
		return array(
			'capacity'         => $capacity,
			'min_items'        => self::clamp_int( self::pick( $in, 'min_items', $base['min_items'] ), 1, $capacity ),
			'allow_duplicates' => self::bool( self::pick( $in, 'allow_duplicates', $base['allow_duplicates'] ), $base['allow_duplicates'] ),
			'max_per_product'  => self::clamp_int( self::pick( $in, 'max_per_product', $base['max_per_product'] ), 1, $capacity ),
			'hide_sold_out'    => self::bool( self::pick( $in, 'hide_sold_out', $base['hide_sold_out'] ), $base['hide_sold_out'] ),
			'allow_coupons'    => self::bool( self::pick( $in, 'allow_coupons', $base['allow_coupons'] ), $base['allow_coupons'] ),
		);
	}

	/**
	 * Sanitize tiers or sizes: clamp, keep the first of each quantity, sort ascending.
	 *
	 * @param mixed $rows     Raw rows.
	 * @param int   $capacity Box capacity.
	 * @param bool  $sizes    True for fixed-box sizes (which carry a tag).
	 * @return array[]
	 */
	private static function sanitize_steps( $rows, $capacity, $sizes ) {
		$by_qty = array();
		foreach ( is_array( $rows ) ? $rows : array() as $row ) {
			if ( ! is_array( $row ) ) {
				continue;
			}
			$qty = self::clamp_int( self::pick( $row, 'qty', 1 ), 1, $capacity );
			if ( isset( $by_qty[ $qty ] ) ) {
				continue;
			}
			$type = self::enum( self::pick( $row, 'discount_type', 'percent' ), self::DISCOUNT_TYPES, 'percent' );
			$step = array(
				'qty'           => $qty,
				'discount_type' => $type,
				'value'         => 'percent' === $type
					? self::clamp_float( self::pick( $row, 'value', 0 ), 0, self::MAX_PERCENT )
					: self::money( self::pick( $row, 'value', 0 ) ),
			);
			if ( $sizes ) {
				$step['tag'] = self::enum( self::pick( $row, 'tag', '' ), self::SIZE_TAGS, '' );
			}
			$by_qty[ $qty ] = $step;
		}
		ksort( $by_qty );
		return array_slice( array_values( $by_qty ), 0, self::MAX_TIERS );
	}

	/**
	 * Sanitize the product source.
	 *
	 * @param array $in       Input section.
	 * @param array $base     Base section.
	 * @param int   $capacity Box capacity.
	 * @return array
	 */
	private static function sanitize_products( array $in, array $base, $capacity ) {
		$caps     = array();
		$raw_caps = self::pick( $in, 'caps', $base['caps'] );
		foreach ( is_array( $raw_caps ) ? $raw_caps : array() as $id => $cap ) {
			$id = (int) $id;
			if ( $id > 0 && is_numeric( $cap ) ) {
				$caps[ $id ] = self::clamp_int( $cap, 1, $capacity );
			}
		}
		return array(
			'source'   => self::enum( self::pick( $in, 'source', $base['source'] ), self::SOURCES, $base['source'] ),
			'ids'      => self::id_list( self::pick( $in, 'ids', $base['ids'] ), self::MAX_PRODUCTS ),
			'term_ids' => self::id_list( self::pick( $in, 'term_ids', $base['term_ids'] ), self::MAX_TERMS ),
			'order'    => self::enum( self::pick( $in, 'order', $base['order'] ), self::ORDERS, $base['order'] ),
			'caps'     => array_slice( $caps, 0, self::MAX_PRODUCTS, true ),
		);
	}

	/**
	 * Sanitize the curated set's discount and required items. Required ids must be in the product list.
	 *
	 * @param array $in   Input section.
	 * @param array $base Base section.
	 * @param int[] $ids  Sanitized product ids.
	 * @return array
	 */
	private static function sanitize_curated( array $in, array $base, array $ids ) {
		$type     = self::enum( self::pick( $in, 'discount_type', $base['discount_type'] ), self::DISCOUNT_TYPES, $base['discount_type'] );
		$value    = self::pick( $in, 'value', $base['value'] );
		$required = self::id_list( self::pick( $in, 'required', $base['required'] ), self::MAX_PRODUCTS );
		return array(
			'discount_type' => $type,
			'value'         => 'percent' === $type ? self::clamp_float( $value, 0, self::MAX_PERCENT ) : self::money( $value ),
			'required'      => array_values( array_intersect( $required, $ids ) ),
		);
	}

	/**
	 * Sanitize the frequently-bought-together settings.
	 *
	 * @param array $in   Input section.
	 * @param array $base Base section.
	 * @return array { anchors, source, ids, max, position, title }.
	 */
	private static function sanitize_fbt( array $in, array $base ) {
		return array(
			'anchors'  => self::id_list( self::pick( $in, 'anchors', $base['anchors'] ), self::MAX_PRODUCTS ),
			'source'   => self::enum( self::pick( $in, 'source', $base['source'] ), self::FBT_SOURCES, $base['source'] ),
			'ids'      => self::id_list( self::pick( $in, 'ids', $base['ids'] ), self::MAX_PRODUCTS ),
			'max'      => self::clamp_int( self::pick( $in, 'max', $base['max'] ), self::MIN_FBT_MAX, self::MAX_FBT_MAX ),
			'position' => self::enum( self::pick( $in, 'position', $base['position'] ), self::FBT_POSITIONS, $base['position'] ),
			'title'    => self::text( self::pick( $in, 'title', $base['title'] ), self::FBT_TITLE_LENGTH ),
		);
	}

	/**
	 * Sanitize the quiz: questions with their answers, the size of the result and its discount.
	 *
	 * @param array $in   Input section.
	 * @param array $base Base section.
	 * @return array { questions, size, fallback, pins, discount_type, value, intro }.
	 */
	private static function sanitize_quiz( array $in, array $base ) {
		$type      = self::enum( self::pick( $in, 'discount_type', $base['discount_type'] ), self::QUIZ_DISCOUNTS, $base['discount_type'] );
		$value     = self::pick( $in, 'value', $base['value'] );
		$questions = self::quiz_questions( self::pick( $in, 'questions', $base['questions'] ) );

		$answer_ids = array();
		foreach ( $questions as $question ) {
			foreach ( $question['answers'] as $answer ) {
				$answer_ids[ $answer['id'] ] = true;
			}
		}

		return array(
			'questions'     => $questions,
			'size'          => self::clamp_int( self::pick( $in, 'size', $base['size'] ), 1, self::QUIZ_MAX_SIZE ),
			'fallback'      => self::id_list( self::pick( $in, 'fallback', $base['fallback'] ), self::QUIZ_MAX_FALLBACK ),
			'pins'          => self::quiz_pins( self::pick( $in, 'pins', $base['pins'] ), $answer_ids ),
			'discount_type' => $type,
			'value'         => 'percent' === $type ? self::clamp_float( $value, 0, self::MAX_PERCENT ) : self::money( $value ),
			'intro'         => self::text( self::pick( $in, 'intro', $base['intro'] ), self::QUIZ_TEXT_LENGTH ),
		);
	}

	/**
	 * Sanitize quiz questions and answers. Ids are kept when they are short, clean and unused,
	 * and made up (q1, a1, ...) otherwise. Answer ids are unique across the whole quiz.
	 *
	 * @param mixed $rows Raw questions.
	 * @return array[]
	 */
	private static function quiz_questions( $rows ) {
		$questions   = array();
		$question_id = array();
		$answer_id   = array();
		foreach ( is_array( $rows ) ? $rows : array() as $row ) {
			if ( ! is_array( $row ) ) {
				continue;
			}
			if ( count( $questions ) >= self::QUIZ_MAX_QUESTIONS ) {
				break;
			}
			$answers = array();
			$raw     = isset( $row['answers'] ) && is_array( $row['answers'] ) ? $row['answers'] : array();
			foreach ( $raw as $answer ) {
				if ( ! is_array( $answer ) ) {
					continue;
				}
				if ( count( $answers ) >= self::QUIZ_MAX_ANSWERS ) {
					break;
				}
				$min = self::money( self::pick( $answer, 'price_min', 0 ) );
				$max = self::money( self::pick( $answer, 'price_max', 0 ) );
				if ( $max > 0 && $max < $min ) {
					$swap = $min;
					$min  = $max;
					$max  = $swap;
				}
				$answers[] = array(
					'id'        => self::quiz_id( self::pick( $answer, 'id', '' ), 'a', $answer_id ),
					'label'     => self::text( self::pick( $answer, 'label', '' ), self::QUIZ_LABEL_LENGTH ),
					'image_id'  => max( 0, (int) self::pick( $answer, 'image_id', 0 ) ),
					'terms'     => self::id_list( self::pick( $answer, 'terms', array() ), self::QUIZ_MAX_TERMS ),
					'price_min' => $min,
					'price_max' => $max,
				);
			}
			$questions[] = array(
				'id'      => self::quiz_id( self::pick( $row, 'id', '' ), 'q', $question_id ),
				'text'    => self::text( self::pick( $row, 'text', '' ), self::QUIZ_TEXT_LENGTH ),
				'answers' => $answers,
			);
		}
		return $questions;
	}

	/**
	 * A short lowercase id, unique among the ids seen so far. A missing, unclean or repeated id becomes prefix + number.
	 *
	 * @param mixed  $value  Raw id.
	 * @param string $prefix Prefix of a made-up id.
	 * @param array  $seen   Ids used so far, by reference.
	 * @return string
	 */
	private static function quiz_id( $value, $prefix, array &$seen ) {
		$id = is_scalar( $value ) ? strtolower( preg_replace( '/[^a-zA-Z0-9_-]/', '', (string) $value ) ) : '';
		$id = substr( (string) $id, 0, self::QUIZ_ID_LENGTH );
		if ( '' === $id || isset( $seen[ $id ] ) ) {
			$number = count( $seen ) + 1;
			while ( isset( $seen[ $prefix . $number ] ) ) {
				++$number;
			}
			$id = $prefix . $number;
		}
		$seen[ $id ] = true;
		return $id;
	}

	/**
	 * Sanitize quiz pins: an exact combination of answers and the products it shows. A pin that names an
	 * unknown answer or no product is dropped, and a repeated combination keeps its first pin.
	 *
	 * @param mixed $rows       Raw pins.
	 * @param array $answer_ids Known answer ids, as keys.
	 * @return array[] List of { answers: string[], ids: int[] }.
	 */
	private static function quiz_pins( $rows, array $answer_ids ) {
		$pins = array();
		foreach ( is_array( $rows ) ? $rows : array() as $row ) {
			if ( ! is_array( $row ) ) {
				continue;
			}
			$answers = array();
			foreach ( isset( $row['answers'] ) && is_array( $row['answers'] ) ? $row['answers'] : array() as $id ) {
				$id = is_scalar( $id ) ? substr( strtolower( preg_replace( '/[^a-zA-Z0-9_-]/', '', (string) $id ) ), 0, self::QUIZ_ID_LENGTH ) : '';
				if ( isset( $answer_ids[ $id ] ) ) {
					$answers[ $id ] = $id;
				}
			}
			$raw_count = isset( $row['answers'] ) && is_array( $row['answers'] ) ? count( $row['answers'] ) : 0;
			$ids       = self::id_list( self::pick( $row, 'ids', array() ), self::QUIZ_MAX_SIZE );
			if ( empty( $answers ) || count( $answers ) !== $raw_count || empty( $ids ) ) {
				continue;
			}
			$answers = array_slice( array_values( $answers ), 0, self::QUIZ_MAX_QUESTIONS );
			$combo   = $answers;
			sort( $combo );
			$key = implode( '|', $combo );
			if ( ! isset( $pins[ $key ] ) ) {
				$pins[ $key ] = array(
					'answers' => $answers,
					'ids'     => $ids,
				);
			}
		}
		return array_slice( array_values( $pins ), 0, self::QUIZ_MAX_PINS );
	}

	/**
	 * Sanitize the schedule. Dates are stored as UTC ISO 8601.
	 *
	 * @param array $in   Input section.
	 * @param array $base Base section.
	 * @return array
	 */
	private static function sanitize_schedule( array $in, array $base ) {
		return array(
			'start'          => array_key_exists( 'start', $in ) ? self::date( $in['start'] ) : $base['start'],
			'end'            => array_key_exists( 'end', $in ) ? self::date( $in['end'] ) : $base['end'],
			'countdown_days' => self::clamp_int( self::pick( $in, 'countdown_days', $base['countdown_days'] ), 0, self::MAX_COUNTDOWN_DAYS ),
			'countdown_end'  => array_key_exists( 'countdown_end', $in ) ? self::date( $in['countdown_end'] ) : $base['countdown_end'],
		);
	}

	/**
	 * Sanitize the extras.
	 *
	 * @param array $in       Input section.
	 * @param array $base     Base section.
	 * @param int   $capacity Box capacity.
	 * @return array
	 */
	private static function sanitize_extras( array $in, array $base, $capacity ) {
		$wrap = self::section( $in, 'gift_wrap' );
		$free = self::section( $in, 'free_gift' );
		$note = self::section( $in, 'gift_note' );
		return array(
			'gift_message' => self::bool( self::pick( $in, 'gift_message', $base['gift_message'] ), $base['gift_message'] ),
			'gift_note'    => array(
				'names'       => self::bool( self::pick( $note, 'names', $base['gift_note']['names'] ), $base['gift_note']['names'] ),
				'hide_prices' => self::bool( self::pick( $note, 'hide_prices', $base['gift_note']['hide_prices'] ), $base['gift_note']['hide_prices'] ),
			),
			'gift_wrap'    => array(
				'enabled' => self::bool( self::pick( $wrap, 'enabled', $base['gift_wrap']['enabled'] ), $base['gift_wrap']['enabled'] ),
				'fee'     => self::money( self::pick( $wrap, 'fee', $base['gift_wrap']['fee'] ) ),
			),
			'free_gift'    => array(
				'enabled'    => self::bool( self::pick( $free, 'enabled', $base['free_gift']['enabled'] ), $base['free_gift']['enabled'] ),
				'product_id' => max( 0, (int) self::pick( $free, 'product_id', $base['free_gift']['product_id'] ) ),
				'min_items'  => self::clamp_int( self::pick( $free, 'min_items', $base['free_gift']['min_items'] ), 1, $capacity ),
			),
		);
	}

	/**
	 * Sanitize the design options.
	 *
	 * @param array $in   Input section.
	 * @param array $base Base section.
	 * @return array
	 */
	private static function sanitize_design( array $in, array $base ) {
		$columns = (int) self::pick( $in, 'columns', $base['columns'] );
		$out     = array(
			'layout'  => self::enum( self::pick( $in, 'layout', $base['layout'] ), self::LAYOUTS, $base['layout'] ),
			'columns' => in_array( $columns, self::COLUMNS, true ) ? $columns : $base['columns'],
		);
		foreach ( self::LENGTHS as $key => $length ) {
			$out[ $key ] = self::text( self::pick( $in, $key, $base[ $key ] ), $length );
		}
		foreach ( array( 'show_hero', 'show_ladder', 'show_stickers' ) as $key ) {
			$out[ $key ] = self::bool( self::pick( $in, $key, $base[ $key ] ), $base[ $key ] );
		}
		$out['accent']        = self::enum( self::pick( $in, 'accent', $base['accent'] ), self::ACCENTS, $base['accent'] );
		$out['accent_color']  = self::hex( $in, 'accent_color', $base );
		$out['theme']         = self::enum( self::pick( $in, 'theme', $base['theme'] ), self::THEMES, $base['theme'] );
		$out['theme_canvas']  = self::hex( $in, 'theme_canvas', $base );
		$out['theme_surface'] = self::hex( $in, 'theme_surface', $base );
		$out['ladder']        = self::enum( self::pick( $in, 'ladder', $base['ladder'] ), self::LADDERS, $base['ladder'] );
		foreach ( self::LADDER_COLORS as $key ) {
			$out[ $key ] = self::hex( $in, $key, $base );
		}
		$out['countdown']      = self::enum( self::pick( $in, 'countdown', $base['countdown'] ), self::COUNTDOWNS, $base['countdown'] );
		$out['countdown_bg']   = self::hex( $in, 'countdown_bg', $base );
		$out['countdown_text'] = self::hex( $in, 'countdown_text', $base );

		$out['template']   = self::enum( self::pick( $in, 'template', $base['template'] ), self::DESIGN_TEMPLATES, $base['template'] );
		$out['flow']       = self::enum( self::pick( $in, 'flow', $base['flow'] ), self::FLOWS, $base['flow'] );
		$out['sync_theme'] = self::bool( self::pick( $in, 'sync_theme', $base['sync_theme'] ), $base['sync_theme'] );

		$colors = self::section( $in, 'colors' );
		foreach ( array_keys( $base['colors'] ) as $key ) {
			$out['colors'][ $key ] = self::design_color( self::pick( $colors, $key, $base['colors'][ $key ] ), $base['colors'][ $key ] );
		}

		$typography                            = self::section( $in, 'typography' );
		$out['typography']['heading_font']     = self::font( self::pick( $typography, 'heading_font', $base['typography']['heading_font'] ), $base['typography']['heading_font'] );
		$out['typography']['body_font']        = self::font( self::pick( $typography, 'body_font', $base['typography']['body_font'] ), $base['typography']['body_font'] );
		$out['typography']['heading_size']     = self::clamp_int( self::pick( $typography, 'heading_size', $base['typography']['heading_size'] ), 32, 96 );
		$weight                                = (int) self::pick( $typography, 'heading_weight', $base['typography']['heading_weight'] );
		$out['typography']['heading_weight']   = in_array( $weight, array( 400, 500, 600, 700, 800 ), true ) ? $weight : $base['typography']['heading_weight'];
		$out['typography']['button_uppercase'] = self::bool( self::pick( $typography, 'button_uppercase', $base['typography']['button_uppercase'] ), $base['typography']['button_uppercase'] );

		$buttons                  = self::section( $in, 'buttons' );
		$out['buttons']['style']  = self::enum( self::pick( $buttons, 'style', $base['buttons']['style'] ), array( 'fill', 'outline', 'soft' ), $base['buttons']['style'] );
		$out['buttons']['size']   = self::enum( self::pick( $buttons, 'size', $base['buttons']['size'] ), array( 's', 'm', 'l' ), $base['buttons']['size'] );
		$out['buttons']['radius'] = self::clamp_int( self::pick( $buttons, 'radius', $base['buttons']['radius'] ), 0, 32 );

		$cards                              = self::section( $in, 'cards' );
		$out['cards']['columns']            = self::clamp_int( self::pick( $cards, 'columns', $base['cards']['columns'] ), 2, 5 );
		$out['cards']['image_ratio']        = self::enum( self::pick( $cards, 'image_ratio', $base['cards']['image_ratio'] ), array( '1/1', '4/5', '4/3' ), $base['cards']['image_ratio'] );
		$out['cards']['image_fit']          = self::enum( self::pick( $cards, 'image_fit', $base['cards']['image_fit'] ), array( 'cover', 'contain' ), $base['cards']['image_fit'] );
		$out['cards']['radius']             = self::clamp_int( self::pick( $cards, 'radius', $base['cards']['radius'] ), 0, 32 );
		$out['cards']['shadow']             = self::enum( self::pick( $cards, 'shadow', $base['cards']['shadow'] ), array( 'none', 'soft', 'strong' ), $base['cards']['shadow'] );
		$out['cards']['show_compare_price'] = self::bool( self::pick( $cards, 'show_compare_price', $base['cards']['show_compare_price'] ), $base['cards']['show_compare_price'] );
		$out['cards']['show_sale_badge']    = self::bool( self::pick( $cards, 'show_sale_badge', $base['cards']['show_sale_badge'] ), $base['cards']['show_sale_badge'] );

		$summary                       = self::section( $in, 'summary' );
		$out['summary']['position']    = self::enum( self::pick( $summary, 'position', $base['summary']['position'] ), array( 'left', 'right', 'bar' ), $base['summary']['position'] );
		$out['summary']['progress']    = self::enum( self::pick( $summary, 'progress', $base['summary']['progress'] ), array( 'bar', 'segments' ), $base['summary']['progress'] );
		$out['summary']['slots']       = self::enum( self::pick( $summary, 'slots', $base['summary']['slots'] ), array( 'photos', 'numbers' ), $base['summary']['slots'] );
		$out['summary']['show_ladder'] = self::bool( self::pick( $summary, 'show_ladder', $base['summary']['show_ladder'] ), $base['summary']['show_ladder'] );

		$spacing                 = self::section( $in, 'spacing' );
		$out['spacing']['width'] = self::enum( self::pick( $spacing, 'width', $base['spacing']['width'] ), array( 'content', 'wide', 'full' ), $base['spacing']['width'] );
		$padding                 = self::section( $spacing, 'padding' );
		foreach ( array( 'top', 'right', 'bottom', 'left' ) as $side ) {
			$out['spacing']['padding'][ $side ] = self::css_length( self::pick( $padding, $side, $base['spacing']['padding'][ $side ] ), $base['spacing']['padding'][ $side ] );
		}

		$advanced                        = self::section( $in, 'advanced' );
		$out['advanced']['css_class']    = self::css_classes( self::pick( $advanced, 'css_class', $base['advanced']['css_class'] ) );
		$out['advanced']['custom_css']   = self::custom_css( self::pick( $advanced, 'custom_css', $base['advanced']['custom_css'] ) );
		$content                         = self::section( $in, 'content' );
		$out['content']['show_headline'] = self::bool( self::pick( $content, 'show_headline', $base['content']['show_headline'] ), $base['content']['show_headline'] );
		$out['content']['headline']      = self::text( self::pick( $content, 'headline', $base['content']['headline'] ), 120 );
		$out['content']['show_intro']    = self::bool( self::pick( $content, 'show_intro', $base['content']['show_intro'] ), $base['content']['show_intro'] );
		$out['content']['intro']         = self::text( self::pick( $content, 'intro', $base['content']['intro'] ), 500 );
		$out['content']['add_label']     = self::text( self::pick( $content, 'add_label', $base['content']['add_label'] ), 40 );
		$out['content']['cart_label']    = self::text( self::pick( $content, 'cart_label', $base['content']['cart_label'] ), 40 );
		$out['content']['show_sort']     = self::bool( self::pick( $content, 'show_sort', $base['content']['show_sort'] ), $base['content']['show_sort'] );
		return $out;
	}

	/**
	 * Sanitize a design colour or WordPress preset reference.
	 *
	 * @param mixed  $value    Raw value.
	 * @param string $fallback Fallback value.
	 * @return string
	 */
	private static function design_color( $value, $fallback ) {
		if ( '' === $value ) {
			return '';
		}
		$hex = Colors::normalize_hex( $value );
		if ( '' !== $hex ) {
			return $hex;
		}
		return is_string( $value ) && preg_match( '/^var\(--wp--preset--color--[a-z0-9-]+\)$/', $value ) ? $value : $fallback;
	}

	/**
	 * Sanitize a bundled font slug or WordPress preset reference.
	 *
	 * @param mixed  $value    Raw value.
	 * @param string $fallback Fallback value.
	 * @return string
	 */
	private static function font( $value, $fallback ) {
		if ( is_string( $value ) && preg_match( '/^var\(--wp--preset--font-family--[a-z0-9-]+\)$/', $value ) ) {
			return $value;
		}
		return self::enum( $value, self::DESIGN_FONTS, $fallback );
	}

	/**
	 * Sanitize a CSS length used for box padding.
	 *
	 * @param mixed  $value    Raw value.
	 * @param string $fallback Fallback value.
	 * @return string
	 */
	private static function css_length( $value, $fallback ) {
		return is_string( $value ) && preg_match( '/^(?:0|(?:\d+(?:\.\d+)?)(?:px|rem|em|%|vw))$/', trim( $value ) ) ? trim( $value ) : $fallback;
	}

	/**
	 * Sanitize a space-separated class list.
	 *
	 * @param mixed $value Raw value.
	 * @return string
	 */
	private static function css_classes( $value ) {
		$classes = preg_split( '/\s+/', is_scalar( $value ) ? trim( (string) $value ) : '' );
		$clean   = array();
		foreach ( $classes as $class ) {
			$class = preg_replace( '/[^A-Za-z0-9_-]/', '', $class );
			if ( '' !== $class ) {
				$clean[] = $class;
			}
		}
		return implode( ' ', array_slice( array_unique( $clean ), 0, 20 ) );
	}

	/**
	 * Strip markup and limit campaign custom CSS to 10 KB.
	 *
	 * CSS that loads anything (url(), image-set() and friends, @import) is refused as a whole. The
	 * check runs on the CSS with its escapes and comments decoded, so `\75rl(` is caught too.
	 *
	 * @param mixed $value Raw value.
	 * @return string
	 */
	private static function custom_css( $value ) {
		$value = is_scalar( $value ) ? strip_tags( (string) $value ) : ''; // phpcs:ignore WordPress.WP.AlternativeFunctions.strip_tags_strip_tags -- Pure class, no WordPress available.
		if ( preg_match( '/(?:^|[^a-z0-9_-])(?:-[a-z]+-)?(?:url|src|image|image-set|cross-fade|element|expression)\s*\(|@import/i', self::decode_css( $value ) ) ) {
			return '';
		}
		$value = str_replace( array( '{', '}' ), '', $value );
		return substr( $value, 0, 10240 );
	}

	/**
	 * CSS as a browser reads it: comments removed, `\hex` and `\char` escapes decoded.
	 *
	 * @param string $css Raw CSS.
	 * @return string
	 */
	private static function decode_css( $css ) {
		$css = (string) preg_replace( '#/\*.*?(?:\*/|$)#s', '', $css );
		$css = (string) preg_replace_callback(
			'/\\\\([0-9a-fA-F]{1,6})\s?/',
			static function ( $escape ) {
				$code = hexdec( $escape[1] );
				// Only ASCII spells a CSS function name; anything else cannot complete one.
				return $code > 0 && $code < 0x80 ? chr( $code ) : "\u{FFFD}";
			},
			$css
		);
		return (string) preg_replace( '/\\\\(.)/su', '$1', $css );
	}

	/**
	 * A #rrggbb colour, or the base colour when the input is not one.
	 *
	 * @param array  $in   Input section.
	 * @param string $key  Key.
	 * @param array  $base Base section.
	 * @return string
	 */
	private static function hex( array $in, $key, array $base ) {
		$hex = Colors::normalize_hex( self::pick( $in, $key, $base[ $key ] ) );
		return '' !== $hex ? $hex : $base[ $key ];
	}

	/**
	 * Get an array section of the input, or an empty array.
	 *
	 * @param array  $input Input.
	 * @param string $key   Section.
	 * @return array
	 */
	private static function section( array $input, $key ) {
		return isset( $input[ $key ] ) && is_array( $input[ $key ] ) ? $input[ $key ] : array();
	}

	/**
	 * Read a key or fall back.
	 *
	 * @param array  $source   Source.
	 * @param string $key      Key.
	 * @param mixed  $fallback Fallback.
	 * @return mixed
	 */
	private static function pick( array $source, $key, $fallback ) {
		return array_key_exists( $key, $source ) ? $source[ $key ] : $fallback;
	}

	/**
	 * Allow only listed values.
	 *
	 * @param mixed  $value    Raw value.
	 * @param array  $allowed  Allowed values.
	 * @param string $fallback Fallback.
	 * @return string
	 */
	private static function enum( $value, array $allowed, $fallback ) {
		return is_string( $value ) && in_array( $value, $allowed, true ) ? $value : $fallback;
	}

	/**
	 * Clamp to an integer range. Non-numeric input becomes the minimum.
	 *
	 * @param mixed $value Raw value.
	 * @param int   $min   Minimum.
	 * @param int   $max   Maximum.
	 * @return int
	 */
	private static function clamp_int( $value, $min, $max ) {
		$value = is_numeric( $value ) ? (int) $value : $min;
		return max( $min, min( $max, $value ) );
	}

	/**
	 * Clamp to a float range, rounded to 4 places. Non-numeric input becomes the minimum.
	 *
	 * @param mixed $value Raw value.
	 * @param float $min   Minimum.
	 * @param float $max   Maximum.
	 * @return float|int
	 */
	private static function clamp_float( $value, $min, $max ) {
		$value  = is_numeric( $value ) ? (float) $value : (float) $min;
		$result = round( max( $min, min( $max, $value ) ), 4 );
		return floor( $result ) === $result ? (int) $result : $result;
	}

	/**
	 * A money amount: zero or more, 4 decimal places at most.
	 *
	 * @param mixed $value Raw value.
	 * @return float|int
	 */
	private static function money( $value ) {
		return self::clamp_float( $value, 0, 100000000 );
	}

	/**
	 * Read a boolean from JSON-like input.
	 *
	 * @param mixed $value    Raw value.
	 * @param bool  $fallback Fallback for unrecognised input.
	 * @return bool
	 */
	private static function bool( $value, $fallback ) {
		$parsed = filter_var( $value, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE );
		return null === $parsed ? (bool) $fallback : $parsed;
	}

	/**
	 * Plain single-line text, clamped to a length.
	 *
	 * @param mixed $value  Raw value.
	 * @param int   $length Maximum characters.
	 * @return string
	 */
	private static function text( $value, $length ) {
		if ( ! is_scalar( $value ) ) {
			return '';
		}
		$value = strip_tags( (string) $value ); // phpcs:ignore WordPress.WP.AlternativeFunctions.strip_tags_strip_tags -- Pure class, no WordPress available.
		$value = trim( (string) preg_replace( '/[\x00-\x1F\x7F\s]+/u', ' ', $value ) );
		return function_exists( 'mb_substr' ) ? mb_substr( $value, 0, $length ) : substr( $value, 0, $length );
	}

	/**
	 * Unique positive ids, in first-seen order.
	 *
	 * @param mixed $value Raw list.
	 * @param int   $limit Maximum entries.
	 * @return int[]
	 */
	private static function id_list( $value, $limit ) {
		$ids = array();
		foreach ( is_array( $value ) ? $value : array() as $id ) {
			if ( is_numeric( $id ) && (int) $id > 0 ) {
				$ids[ (int) $id ] = (int) $id;
			}
		}
		return array_slice( array_values( $ids ), 0, $limit );
	}

	/**
	 * Normalize a date to UTC ISO 8601 (`2026-11-01T00:00:00Z`), or null.
	 *
	 * @param mixed $value Raw value. A string without a zone is read as UTC.
	 * @return string|null
	 */
	private static function date( $value ) {
		if ( ! is_string( $value ) || '' === trim( $value ) ) {
			return null;
		}
		try {
			$date = new \DateTimeImmutable( trim( $value ), new \DateTimeZone( 'UTC' ) );
		} catch ( \Exception $e ) {
			return null;
		}
		return $date->setTimezone( new \DateTimeZone( 'UTC' ) )->format( 'Y-m-d\TH:i:s\Z' );
	}
}
