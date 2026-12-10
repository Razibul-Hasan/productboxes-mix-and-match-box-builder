<?php
/**
 * The quiz result endpoint: `?wc-ajax=mmbb_quiz_result`.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Storefront;

use MixMax\BoxBuilder\Campaigns\Campaign_Repository;
use MixMax\BoxBuilder\Campaigns\Config;
use MixMax\BoxBuilder\Campaigns\Status;
use MixMax\BoxBuilder\Cart\Box_Text;
use MixMax\BoxBuilder\Settings\Settings;

defined( 'ABSPATH' ) || exit;

/** Answers in, the recommended set out. It only reads: nothing is stored and nothing is added to a cart. */
final class Quiz_Result {
	/** Nonce action for the endpoint. */
	const NONCE_ACTION = 'mmbb_quiz_result';

	/** Register the WooCommerce AJAX action. */
	public function register() {
		add_action( 'wc_ajax_mmbb_quiz_result', array( $this, 'handle' ) );
	}

	/**
	 * The endpoint URL for the storefront script.
	 *
	 * @return string
	 */
	public static function endpoint() {
		return \WC_AJAX::get_endpoint( 'mmbb_quiz_result' );
	}

	/**
	 * Clean a posted list of answer ids. Only short ids are kept; whether they are right is the matcher's check.
	 *
	 * @param mixed $raw Posted value.
	 * @return string[]
	 */
	public static function read_answers( $raw ) {
		$out = array();
		foreach ( is_array( $raw ) ? array_slice( $raw, 0, Config::QUIZ_MAX_QUESTIONS ) : array() as $answer ) {
			$out[] = is_scalar( $answer ) ? substr( sanitize_key( (string) $answer ), 0, Config::QUIZ_ID_LENGTH ) : '';
		}
		return $out;
	}

	/**
	 * The rows a result is shown with.
	 *
	 * @param array $config      Campaign config.
	 * @param array $answer_ids  Answer ids.
	 * @param int   $campaign_id Campaign id; 0 for a draft, which is never cached.
	 * @return array|null { products, set_size }, or null for invalid answers.
	 */
	public static function build( array $config, array $answer_ids, $campaign_id ) {
		$ids = Quiz_Matcher::result( $config, $answer_ids, $campaign_id );
		if ( null === $ids ) {
			return null;
		}
		return array(
			'products' => Payload::quiz_rows( $ids ),
			'set_size' => count( $ids ),
		);
	}

	/** Answer the request: the products of the set for these answers. */
	public function handle() {
		if ( ! check_ajax_referer( self::NONCE_ACTION, 'nonce', false ) ) {
			$this->fail( 'mmbb_nonce_expired' );
		}
		if ( ! Settings::get( 'enabled' ) ) {
			$this->fail( 'campaign_unavailable' );
		}

		$campaign_id = isset( $_POST['campaign_id'] ) ? absint( wp_unslash( $_POST['campaign_id'] ) ) : 0; // phpcs:ignore WordPress.Security.NonceVerification.Missing -- Verified above.
		$campaign    = ( new Campaign_Repository() )->find( $campaign_id );
		if ( ! $campaign ) {
			$this->fail( 'campaign_not_found' );
		}
		if ( 'quiz' !== $campaign['config']['type'] || ! Status::is_live( $campaign['status'] ) ) {
			$this->fail( 'campaign_unavailable' );
		}

		$raw    = isset( $_POST['answers'] ) && is_array( $_POST['answers'] ) ? wp_unslash( $_POST['answers'] ) : array(); // phpcs:ignore WordPress.Security.NonceVerification.Missing,WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Verified above; every answer is sanitized by read_answers().
		$result = self::build( $campaign['config'], self::read_answers( $raw ), (int) $campaign['id'] );
		if ( null === $result ) {
			$this->fail( 'quiz_answers' );
		}
		wp_send_json_success( $result );
	}

	/**
	 * Send an error and stop.
	 *
	 * @param string $code Error code.
	 */
	private function fail( $code ) {
		$error = Box_Text::error( $code );
		wp_send_json_error(
			array(
				'code'    => $error['code'],
				'message' => $error['message'],
			),
			$error['status']
		);
	}
}
