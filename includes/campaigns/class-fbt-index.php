<?php
/**
 * Which "frequently bought together" campaign shows on which product page.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Campaigns;

defined( 'ABSPATH' ) || exit;

/**
 * One autoloaded option maps product id => campaign id, so a product page costs one option read
 * and no queries. The map is rebuilt whenever a campaign is saved, goes live or off, is paused
 * or resumed, or is deleted.
 */
final class Fbt_Index {
	/** Option holding the map. */
	const OPTION = 'mmbb_fbt_index';

	/** Register hooks. */
	public function register() {
		add_action( 'mmbb_campaign_saved', array( __CLASS__, 'rebuild' ) );
		add_action( 'transition_post_status', array( $this, 'on_status_change' ), 10, 3 );
		add_action( 'trashed_post', array( $this, 'on_post_change' ) );
		add_action( 'untrashed_post', array( $this, 'on_post_change' ) );
		add_action( 'deleted_post', array( $this, 'on_post_change' ), 10, 2 );
		add_action( 'added_post_meta', array( $this, 'on_meta_change' ), 10, 3 );
		add_action( 'deleted_post_meta', array( $this, 'on_meta_change' ), 10, 3 );
	}

	/**
	 * On `transition_post_status`: a campaign went live or back to draft.
	 *
	 * @param string   $new_status New status.
	 * @param string   $old_status Old status.
	 * @param \WP_Post $post       Post.
	 */
	public function on_status_change( $new_status, $old_status, $post ) {
		if ( $new_status !== $old_status && $post instanceof \WP_Post && Post_Type::NAME === $post->post_type ) {
			self::rebuild();
		}
	}

	/**
	 * On `trashed_post`, `untrashed_post` and `deleted_post`.
	 *
	 * @param int           $post_id Post id.
	 * @param \WP_Post|null $post    The post, when the hook passes it (a deleted post can no longer be looked up).
	 */
	public function on_post_change( $post_id, $post = null ) {
		$type = $post instanceof \WP_Post ? $post->post_type : get_post_type( $post_id );
		if ( Post_Type::NAME === $type ) {
			self::rebuild();
		}
	}

	/**
	 * On `added_post_meta` and `deleted_post_meta`: a campaign was paused or resumed.
	 *
	 * @param int|int[] $meta_ids Meta ids (the first argument, unused).
	 * @param int       $post_id  Post id.
	 * @param string    $meta_key Meta key.
	 */
	public function on_meta_change( $meta_ids, $post_id, $meta_key ) {
		unset( $meta_ids );
		if ( Post_Type::META_PAUSED === $meta_key && Post_Type::NAME === get_post_type( $post_id ) ) {
			self::rebuild();
		}
	}

	/**
	 * The map. It is built the first time it is asked for, so a store that has never had one pays
	 * for the build once and reads the option after that.
	 *
	 * @return array<int, int> Product id => campaign id.
	 */
	public static function get() {
		$index = get_option( self::OPTION, null );
		return is_array( $index ) ? $index : self::rebuild();
	}

	/**
	 * The campaign that shows on a product page, or 0.
	 *
	 * @param int $product_id Product id.
	 * @return int
	 */
	public static function campaign_for( $product_id ) {
		$index = self::get();
		return isset( $index[ (int) $product_id ] ) ? (int) $index[ (int) $product_id ] : 0;
	}

	/**
	 * Work out the map from the campaigns and store it.
	 *
	 * Campaigns that are live, or scheduled to start, can claim a product page (the page checks again
	 * that the campaign is live when it shows). A live campaign beats a scheduled one, and between
	 * two of the same kind the newest wins.
	 *
	 * @return array<int, int> Product id => campaign id.
	 */
	public static function rebuild() {
		$repo   = new Campaign_Repository();
		$ranked = array();
		$ids    = get_posts(
			array(
				'post_type'              => Post_Type::NAME,
				'post_status'            => 'publish',
				'posts_per_page'         => -1,
				'orderby'                => 'ID',
				'order'                  => 'ASC',
				'fields'                 => 'ids',
				'no_found_rows'          => true,
				'update_post_term_cache' => false,
			)
		);
		foreach ( $ids as $id ) {
			$campaign = $repo->find( $id );
			if ( ! $campaign || 'fbt' !== $campaign['config']['type'] ) {
				continue;
			}
			if ( Status::is_live( $campaign['status'] ) ) {
				$rank = 2;
			} elseif ( Status::SCHEDULED === $campaign['status'] ) {
				$rank = 1;
			} else {
				continue;
			}
			foreach ( $campaign['config']['fbt']['anchors'] as $product_id ) {
				$product_id = (int) $product_id;
				// Ascending ids, so a later campaign of the same rank is the newer one.
				if ( ! isset( $ranked[ $product_id ] ) || $rank >= $ranked[ $product_id ]['rank'] ) {
					$ranked[ $product_id ] = array(
						'rank'     => $rank,
						'campaign' => (int) $campaign['id'],
					);
				}
			}
		}

		$index = array();
		foreach ( $ranked as $product_id => $entry ) {
			$index[ $product_id ] = $entry['campaign'];
		}
		update_option( self::OPTION, $index, true );
		return $index;
	}
}
