<?php
/**
 * Turn a shopper's quiz answers into the products of the recommended set.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Storefront;

use MixMax\BoxBuilder\Campaigns\Config;
use MixMax\BoxBuilder\Cart\Box_Resolver;

defined( 'ABSPATH' ) || exit;

/**
 * The matching is deterministic: the same answers and catalog always give the same products.
 *
 * The ranking, price and term rules are pure (no WordPress needed). The catalog queries sit around them.
 */
final class Quiz_Matcher {
	/** Prefix of the result transients. */
	const TRANSIENT_PREFIX = 'mmbb_quiz_';

	/** Most products one catalog query reads. */
	const CANDIDATES = 60;

	/** How long a result is kept, in seconds. */
	const CACHE_TTL = 3600;

	/**
	 * The answers a shopper picked, one per asked question, in question order.
	 *
	 * @param array $config     Campaign config.
	 * @param mixed $answer_ids One answer id per question, in order.
	 * @return array[]|null The answers, or null when the list is not a valid set of answers.
	 */
	public static function selected( array $config, $answer_ids ) {
		if ( ! isset( $config['quiz']['questions'] ) || ! is_array( $answer_ids ) ) {
			return null;
		}
		$questions  = Config::active_questions( $config['quiz'] );
		$answer_ids = array_values( $answer_ids );
		if ( empty( $questions ) || count( $questions ) !== count( $answer_ids ) ) {
			return null;
		}
		$selected = array();
		foreach ( $questions as $index => $question ) {
			$found = null;
			foreach ( $question['answers'] as $answer ) {
				if ( is_string( $answer_ids[ $index ] ) && $answer['id'] === $answer_ids[ $index ] ) {
					$found = $answer;
					break;
				}
			}
			if ( null === $found ) {
				return null;
			}
			$selected[] = $found;
		}
		return $selected;
	}

	/**
	 * The pinned products for an exact combination of answers.
	 *
	 * @param array    $quiz     Quiz section of the config.
	 * @param string[] $answer_ids Answer ids picked.
	 * @return int[]|null Product ids, or null when no pin matches.
	 */
	public static function pin_ids( array $quiz, array $answer_ids ) {
		$picked = array_map( 'strval', $answer_ids );
		sort( $picked );
		foreach ( $quiz['pins'] as $pin ) {
			$combo = array_map( 'strval', $pin['answers'] );
			sort( $combo );
			if ( $combo === $picked ) {
				return array_map( 'intval', $pin['ids'] );
			}
		}
		return null;
	}

	/**
	 * The price range every answer allows together.
	 *
	 * @param array[] $selected Picked answers.
	 * @return array { 0: lowest price, 1: highest price, 0 for no limit }.
	 */
	public static function price_window( array $selected ) {
		$low  = 0;
		$high = 0;
		foreach ( $selected as $answer ) {
			$low = max( $low, (float) $answer['price_min'] );
			if ( (float) $answer['price_max'] > 0 ) {
				$high = $high > 0 ? min( $high, (float) $answer['price_max'] ) : (float) $answer['price_max'];
			}
		}
		return array( $low, $high );
	}

	/**
	 * Whether a price is inside every picked price band.
	 *
	 * @param array[]   $selected Picked answers.
	 * @param float|int $price    Price in the store currency.
	 * @return bool
	 */
	public static function fits_price( array $selected, $price ) {
		list( $low, $high ) = self::price_window( $selected );
		if ( $high > 0 && $low > $high ) {
			return false;
		}
		return (float) $price >= $low && ( $high <= 0 || (float) $price <= $high );
	}

	/**
	 * Whether a product carries a term of every picked answer that has terms.
	 *
	 * @param array[] $selected Picked answers.
	 * @param int[]   $terms    Term ids of the product.
	 * @return bool
	 */
	public static function fits_terms( array $selected, array $terms ) {
		foreach ( $selected as $answer ) {
			if ( ! empty( $answer['terms'] ) && ! array_intersect( $answer['terms'], $terms ) ) {
				return false;
			}
		}
		return true;
	}

	/**
	 * How many of the picked answers with terms a product matches.
	 *
	 * @param array[] $selected Picked answers.
	 * @param int[]   $terms    Term ids of the product.
	 * @return int
	 */
	public static function score( array $selected, array $terms ) {
		$score = 0;
		foreach ( $selected as $answer ) {
			if ( ! empty( $answer['terms'] ) && array_intersect( $answer['terms'], $terms ) ) {
				++$score;
			}
		}
		return $score;
	}

	/**
	 * Choose from a pool of candidates: those that match every answer first, best sellers first, then
	 * (when there are too few) the ones that match the most answers and still fit the price bands.
	 *
	 * @param array[] $pool     Candidates: { id, sales, price, terms }.
	 * @param array[] $selected Picked answers.
	 * @param int     $size     Most products to choose.
	 * @return int[] Candidate ids, best first.
	 */
	public static function choose( array $pool, array $selected, $size ) {
		$strict  = array();
		$relaxed = array();
		$seen    = array();
		foreach ( $pool as $candidate ) {
			if ( isset( $seen[ $candidate['id'] ] ) || ! self::fits_price( $selected, $candidate['price'] ) ) {
				continue;
			}
			$seen[ $candidate['id'] ] = true;
			$candidate['score']       = self::score( $selected, $candidate['terms'] );
			if ( self::fits_terms( $selected, $candidate['terms'] ) ) {
				$strict[] = $candidate;
			} else {
				$relaxed[] = $candidate;
			}
		}

		usort( $strict, array( self::class, 'compare_sales' ) );
		usort( $relaxed, array( self::class, 'compare_score' ) );

		$ids = array();
		foreach ( array_merge( $strict, $relaxed ) as $candidate ) {
			if ( count( $ids ) >= $size ) {
				break;
			}
			$ids[] = (int) $candidate['id'];
		}
		return $ids;
	}

	/**
	 * Best sellers first, then the lower id.
	 *
	 * @param array $a Candidate.
	 * @param array $b Candidate.
	 * @return int
	 */
	public static function compare_sales( $a, $b ) {
		$cmp = (int) $b['sales'] <=> (int) $a['sales'];
		return 0 !== $cmp ? $cmp : (int) $a['id'] <=> (int) $b['id'];
	}

	/**
	 * Most answers matched first, then best sellers, then the lower id.
	 *
	 * @param array $a Candidate.
	 * @param array $b Candidate.
	 * @return int
	 */
	public static function compare_score( $a, $b ) {
		$cmp = (int) $b['score'] <=> (int) $a['score'];
		return 0 !== $cmp ? $cmp : self::compare_sales( $a, $b );
	}

	/**
	 * The recommended products for a set of answers.
	 *
	 * @param array    $config      Campaign config.
	 * @param string[] $answer_ids  One answer id per question, in order.
	 * @param int      $campaign_id Campaign id, for the cache. Use 0 for an unsaved draft: nothing is cached.
	 * @return int[]|null Product (or variation) ids, best first, at most `quiz.size`; null for invalid answers.
	 */
	public static function result( array $config, $answer_ids, $campaign_id = 0 ) {
		$selected = self::selected( $config, $answer_ids );
		if ( null === $selected ) {
			return null;
		}
		$answer_ids = array_values( $answer_ids );
		$key        = '';
		if ( $campaign_id > 0 ) {
			$key    = self::TRANSIENT_PREFIX . (int) $campaign_id . '_' . (int) get_option( Payload::GENERATION_OPTION, 0 ) . '_' . md5( implode( '|', $answer_ids ) );
			$cached = get_transient( $key );
			if ( is_array( $cached ) ) {
				return array_map( 'intval', $cached );
			}
		}

		$ids = self::compute( $config['quiz'], $selected, $answer_ids );
		if ( '' !== $key ) {
			set_transient( $key, $ids, self::CACHE_TTL );
		}
		return $ids;
	}

	/**
	 * The answers' labels and ids, for the cart and the order.
	 *
	 * @param array[] $selected Picked answers.
	 * @return array { ids: string[], labels: string[] }.
	 */
	public static function snapshot( array $selected ) {
		return array(
			'ids'    => array_column( $selected, 'id' ),
			'labels' => array_column( $selected, 'label' ),
		);
	}

	/**
	 * Which of these ids can go in a box now: published, purchasable, in stock and not a container.
	 *
	 * @param int[] $ids Product or variation ids.
	 * @return array<int, int> Id => parent product id, in the order given, each product once.
	 */
	public static function available( array $ids ) {
		$out     = array();
		$parents = array();
		foreach ( $ids as $id ) {
			$id      = (int) $id;
			$product = $id > 0 ? wc_get_product( $id ) : false;
			if ( ! $product instanceof \WC_Product || isset( $out[ $id ] ) ) {
				continue;
			}
			$is_variation = $product->is_type( 'variation' );
			$parent       = $is_variation ? (int) $product->get_parent_id() : (int) $product->get_id();
			$row          = array(
				'product_id'   => $parent,
				'variation_id' => $is_variation ? (int) $product->get_id() : 0,
			);
			if ( isset( $parents[ $parent ] ) || ! Box_Resolver::is_offerable( $product, $row ) || ! $product->is_in_stock() ) {
				continue;
			}
			$parents[ $parent ] = true;
			$out[ $id ]         = $parent;
		}
		return $out;
	}

	/**
	 * Work out the result: a pin, else the catalog match, filled from the fallback and the best sellers.
	 *
	 * @param array    $quiz       Quiz section.
	 * @param array[]  $selected   Picked answers.
	 * @param string[] $answer_ids Picked answer ids.
	 * @return int[]
	 */
	private static function compute( array $quiz, array $selected, array $answer_ids ) {
		$size = max( 1, (int) $quiz['size'] );

		$pinned = self::pin_ids( $quiz, $answer_ids );
		if ( null !== $pinned ) {
			$ids = array_slice( array_keys( self::available( $pinned ) ), 0, $size );
			if ( $ids ) {
				return $ids;
			}
		}

		$selected = self::with_valid_terms( $selected );
		$taxes    = array();
		foreach ( $selected as $answer ) {
			foreach ( $answer['terms'] as $term_id ) {
				$term = get_term( (int) $term_id );
				if ( $term instanceof \WP_Term ) {
					$taxes[ $term->taxonomy ] = true;
				}
			}
		}
		$taxes = array_keys( $taxes );

		$tax_query = array();
		foreach ( $selected as $answer ) {
			if ( empty( $answer['terms'] ) ) {
				continue;
			}
			$by_tax = array( 'relation' => 'OR' );
			foreach ( self::group_by_taxonomy( $answer['terms'] ) as $taxonomy => $term_ids ) {
				$by_tax[] = array(
					'taxonomy'         => $taxonomy,
					'field'            => 'term_id',
					'terms'            => $term_ids,
					'include_children' => true,
				);
			}
			$tax_query[] = $by_tax;
		}

		list( $low, $high ) = self::price_window( $selected );
		$pool               = self::load( self::query( $tax_query, $low, $high, self::CANDIDATES ), $taxes );
		$ids                = self::choose( $pool, $selected, $size );
		if ( count( $ids ) < $size ) {
			// Too few match everything: widen to the products that fit the price bands.
			$pool = array_merge( $pool, self::load( self::query( array(), $low, $high, self::CANDIDATES ), $taxes ) );
			$ids  = self::choose( $pool, $selected, $size );
		}

		if ( count( $ids ) < $size ) {
			$ids = self::fill( $ids, array_map( 'intval', $quiz['fallback'] ), $size );
		}
		if ( count( $ids ) < $size ) {
			$best = self::load( self::query( array(), 0, 0, $size * 4 ), array() );
			usort( $best, array( self::class, 'compare_sales' ) );
			$ids = self::fill( $ids, array_column( $best, 'id' ), $size );
		}
		return $ids;
	}

	/**
	 * Add the available ids from a list, in order, until the result is full. A product is never added twice.
	 *
	 * @param int[] $ids   Ids so far.
	 * @param int[] $extra Ids to add from.
	 * @param int   $size  Result size.
	 * @return int[]
	 */
	private static function fill( array $ids, array $extra, $size ) {
		$have = array();
		foreach ( $ids as $id ) {
			$product = wc_get_product( $id );
			if ( $product instanceof \WC_Product ) {
				$have[ $product->is_type( 'variation' ) ? (int) $product->get_parent_id() : (int) $product->get_id() ] = true;
			}
		}
		foreach ( self::available( $extra ) as $id => $parent ) {
			if ( count( $ids ) >= $size ) {
				break;
			}
			if ( ! isset( $have[ $parent ] ) && ! in_array( $id, $ids, true ) ) {
				$have[ $parent ] = true;
				$ids[]           = $id;
			}
		}
		return $ids;
	}

	/**
	 * Keep only the terms that exist and belong to a category, a tag or a product attribute.
	 *
	 * @param array[] $selected Picked answers.
	 * @return array[]
	 */
	private static function with_valid_terms( array $selected ) {
		foreach ( $selected as $index => $answer ) {
			$terms = array();
			foreach ( $answer['terms'] as $term_id ) {
				$term = get_term( (int) $term_id );
				if ( $term instanceof \WP_Term && ( in_array( $term->taxonomy, array( 'product_cat', 'product_tag' ), true ) || 0 === strpos( $term->taxonomy, 'pa_' ) ) ) {
					$terms[] = (int) $term->term_id;
				}
			}
			$selected[ $index ]['terms'] = $terms;
		}
		return $selected;
	}

	/**
	 * Group term ids by their taxonomy.
	 *
	 * @param int[] $term_ids Term ids that are known to exist.
	 * @return array<string, int[]>
	 */
	private static function group_by_taxonomy( array $term_ids ) {
		$groups = array();
		foreach ( $term_ids as $term_id ) {
			$term = get_term( (int) $term_id );
			if ( $term instanceof \WP_Term ) {
				$groups[ $term->taxonomy ][] = (int) $term->term_id;
			}
		}
		return $groups;
	}

	/**
	 * Ids of in-stock simple products, best sellers first, inside an optional price range.
	 *
	 * @param array     $tax_query Extra taxonomy clauses, all of which must match.
	 * @param float|int $low       Lowest price; 0 for none.
	 * @param float|int $high      Highest price; 0 for none.
	 * @param int       $limit     Most ids.
	 * @return int[]
	 */
	private static function query( array $tax_query, $low, $high, $limit ) {
		$meta = array(
			array(
				'key'     => '_stock_status',
				'value'   => array( 'instock', 'onbackorder' ),
				'compare' => 'IN',
			),
		);
		if ( $low > 0 || $high > 0 ) {
			$meta[] = array(
				'key'     => '_price',
				'value'   => $high > 0 ? array( $low, $high ) : $low,
				'type'    => 'NUMERIC',
				'compare' => $high > 0 ? 'BETWEEN' : '>=',
			);
		}
		// Best sellers first, but keep products that have no sales count saved yet.
		$meta[] = array(
			'relation' => 'OR',
			'sales'    => array(
				'key'     => 'total_sales',
				'type'    => 'NUMERIC',
				'compare' => 'EXISTS',
			),
			array(
				'key'     => 'total_sales',
				'compare' => 'NOT EXISTS',
			),
		);
		$query  = new \WP_Query(
			array(
				'post_type'           => 'product',
				'post_status'         => 'publish',
				'fields'              => 'ids',
				'posts_per_page'      => max( 1, (int) $limit ),
				'no_found_rows'       => true,
				'ignore_sticky_posts' => true,
				'orderby'             => array(
					'sales' => 'DESC',
					'ID'    => 'ASC',
				),
				'meta_query'          => $meta, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query -- Stock, price and sales, bounded by the limit.
				'tax_query'           => array_merge( // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_tax_query -- Answers' terms, bounded by the limit.
					array(
						'relation' => 'AND',
						array(
							'taxonomy' => 'product_type',
							'field'    => 'slug',
							'terms'    => array( 'simple' ),
						),
					),
					$tax_query
				),
			)
		);
		return array_map( 'intval', $query->posts );
	}

	/**
	 * Load candidates: the products that can go in a box, with their sales, price and terms.
	 *
	 * @param int[]    $ids        Product ids.
	 * @param string[] $taxonomies Taxonomies whose terms matter.
	 * @return array[] { id, sales, price, terms }.
	 */
	private static function load( array $ids, array $taxonomies ) {
		if ( empty( $ids ) ) {
			return array();
		}
		_prime_post_caches( $ids, true, true );
		$out = array();
		foreach ( $ids as $id ) {
			$product = wc_get_product( $id );
			if ( ! $product instanceof \WC_Product || 'hidden' === $product->get_catalog_visibility() || ! $product->is_in_stock() ) {
				continue;
			}
			$row = array(
				'product_id'   => (int) $product->get_id(),
				'variation_id' => 0,
			);
			if ( ! Box_Resolver::is_offerable( $product, $row ) ) {
				continue;
			}
			$terms = array();
			foreach ( $taxonomies as $taxonomy ) {
				$found = wp_get_object_terms( (int) $id, $taxonomy, array( 'fields' => 'ids' ) );
				if ( is_wp_error( $found ) ) {
					continue;
				}
				foreach ( $found as $term_id ) {
					$terms[] = (int) $term_id;
					if ( is_taxonomy_hierarchical( $taxonomy ) ) {
						// A product in a sub-category also belongs to its parents.
						$terms = array_merge( $terms, array_map( 'intval', get_ancestors( (int) $term_id, $taxonomy, 'taxonomy' ) ) );
					}
				}
			}
			$out[] = array(
				'id'    => (int) $id,
				'sales' => (int) $product->get_total_sales(),
				'price' => (float) $product->get_price(),
				'terms' => array_values( array_unique( $terms ) ),
			);
		}
		return $out;
	}
}
