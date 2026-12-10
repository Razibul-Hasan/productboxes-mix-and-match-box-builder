<?php
/**
 * The pure parts of the quiz matcher: answers, pins, price bands, terms and ranking.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Tests\Unit;

defined( 'ABSPATH' ) || exit;

use MixMax\BoxBuilder\Autoloader;
use MixMax\BoxBuilder\Campaigns\Config;
use MixMax\BoxBuilder\Storefront\Quiz_Matcher;
use PHPUnit\Framework\TestCase;

require_once dirname( __DIR__, 3 ) . '/includes/class-autoloader.php';
Autoloader::register();

/** The catalog queries need WordPress; the rules around them do not. */
class QuizMatcherTest extends TestCase {
	/**
	 * A quiz config: what for (terms 10 and 20), style (term 30 or none) and a price band question.
	 *
	 * @param array $quiz Quiz overrides.
	 * @return array
	 */
	private function config( array $quiz = array() ) {
		return Config::sanitize(
			array(
				'type' => 'quiz',
				'quiz' => array_merge(
					array(
						'questions' => array(
							array(
								'id'      => 'q1',
								'text'    => 'For?',
								'answers' => array(
									array(
										'id'    => 'a1',
										'label' => 'Skin',
										'terms' => array( 10 ),
									),
									array(
										'id'    => 'a2',
										'label' => 'Hair',
										'terms' => array( 20 ),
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
							array(
								'id'      => 'q3',
								'text'    => 'Skipped: one answer only',
								'answers' => array(
									array(
										'id'    => 'a6',
										'label' => 'Lonely',
									),
								),
							),
						),
					),
					$quiz
				),
			)
		);
	}

	/** One valid answer per asked question gives those answers. */
	public function test_selected_answers() {
		$config   = $this->config();
		$selected = Quiz_Matcher::selected( $config, array( 'a2', 'a4' ) );
		$this->assertSame( array( 'a2', 'a4' ), array_column( $selected, 'id' ) );
		$this->assertSame(
			array(
				'ids'    => array( 'a2', 'a4' ),
				'labels' => array( 'Hair', 'Mid' ),
			),
			Quiz_Matcher::snapshot( $selected )
		);
	}

	/** Wrong counts, unknown ids, an answer of another question and non-strings are all refused. */
	public function test_invalid_answers_are_refused() {
		$config = $this->config();
		$this->assertNull( Quiz_Matcher::selected( $config, array() ) );
		$this->assertNull( Quiz_Matcher::selected( $config, array( 'a1' ) ) );
		$this->assertNull( Quiz_Matcher::selected( $config, array( 'a1', 'a3', 'a6' ) ), 'The question with one answer is not asked.' );
		$this->assertNull( Quiz_Matcher::selected( $config, array( 'a1', 'nope' ) ) );
		$this->assertNull( Quiz_Matcher::selected( $config, array( 'a3', 'a1' ) ), 'Answers must be in question order.' );
		$this->assertNull( Quiz_Matcher::selected( $config, array( 'a1', 4 ) ) );
		$this->assertNull( Quiz_Matcher::selected( $config, 'a1' ) );
	}

	/** A pin applies to the exact combination, whatever order it was written in. */
	public function test_pins_match_the_exact_combination() {
		$config = $this->config(
			array(
				'pins' => array(
					array(
						'answers' => array( 'a4', 'a1' ),
						'ids'     => array( 7, 8 ),
					),
				),
			)
		);
		$this->assertSame( array( 7, 8 ), Quiz_Matcher::pin_ids( $config['quiz'], array( 'a1', 'a4' ) ) );
		$this->assertNull( Quiz_Matcher::pin_ids( $config['quiz'], array( 'a1', 'a3' ) ) );
		$this->assertNull( Quiz_Matcher::pin_ids( $config['quiz'], array( 'a2', 'a4' ) ) );
	}

	/** Price bands from several answers narrow to one range. */
	public function test_price_window_and_fit() {
		$config   = $this->config();
		$selected = Quiz_Matcher::selected( $config, array( 'a1', 'a4' ) );
		$this->assertEquals( array( 25, 60 ), Quiz_Matcher::price_window( $selected ) );
		$this->assertTrue( Quiz_Matcher::fits_price( $selected, 25 ) );
		$this->assertTrue( Quiz_Matcher::fits_price( $selected, 60 ) );
		$this->assertFalse( Quiz_Matcher::fits_price( $selected, 24.99 ) );
		$this->assertFalse( Quiz_Matcher::fits_price( $selected, 60.01 ) );

		$open = Quiz_Matcher::selected( $config, array( 'a1', 'a5' ) );
		$this->assertTrue( Quiz_Matcher::fits_price( $open, 5000 ) );
		$this->assertFalse( Quiz_Matcher::fits_price( $open, 59 ) );

		$none = Quiz_Matcher::selected( $this->config(), array( 'a1', 'a3' ) );
		$this->assertTrue( Quiz_Matcher::fits_price( $none, 0 ) );
	}

	/** A product must carry a term of every answer that has terms. */
	public function test_terms_and_score() {
		$selected = Quiz_Matcher::selected( $this->config(), array( 'a2', 'a3' ) );
		$this->assertTrue( Quiz_Matcher::fits_terms( $selected, array( 20, 99 ) ) );
		$this->assertFalse( Quiz_Matcher::fits_terms( $selected, array( 10 ) ) );
		$this->assertSame( 1, Quiz_Matcher::score( $selected, array( 20 ) ) );
		$this->assertSame( 0, Quiz_Matcher::score( $selected, array( 10 ) ) );
	}

	/**
	 * A catalog candidate.
	 *
	 * @param int   $id    Product id.
	 * @param int   $sales Total sales.
	 * @param int   $price Price.
	 * @param int[] $terms Term ids.
	 * @return array
	 */
	private function candidate( $id, $sales, $price, array $terms ) {
		return array(
			'id'    => $id,
			'sales' => $sales,
			'price' => $price,
			'terms' => $terms,
		);
	}

	/** Matching products come first, best sellers first, then the lower id. */
	public function test_choose_ranks_strict_matches_by_sales() {
		$selected = Quiz_Matcher::selected( $this->config(), array( 'a1', 'a4' ) );
		$pool     = array(
			$this->candidate( 5, 10, 30, array( 10 ) ),
			$this->candidate( 3, 10, 30, array( 10 ) ),
			$this->candidate( 4, 50, 30, array( 10 ) ),
			$this->candidate( 6, 99, 30, array( 20 ) ),
			$this->candidate( 7, 99, 90, array( 10 ) ),
		);
		$this->assertSame( array( 4, 3, 5 ), Quiz_Matcher::choose( $pool, $selected, 3 ) );
		$this->assertSame( array( 4, 3 ), Quiz_Matcher::choose( $pool, $selected, 2 ) );
	}

	/** With too few matches the rest come from products inside the price bands, by how many answers they match. */
	public function test_choose_relaxes_to_the_price_bands() {
		$selected = Quiz_Matcher::selected( $this->config(), array( 'a2', 'a4' ) );
		$pool     = array(
			$this->candidate( 1, 5, 30, array( 20 ) ),
			$this->candidate( 2, 100, 30, array( 10 ) ),
			$this->candidate( 3, 70, 30, array( 20, 10 ) ),
			$this->candidate( 4, 100, 99, array( 20 ) ),
			$this->candidate( 1, 5, 30, array( 20 ) ),
		);
		// 3 and 1 match the answer; 2 only fits the price; 4 is out of the band.
		$this->assertSame( array( 3, 1, 2 ), Quiz_Matcher::choose( $pool, $selected, 3 ) );
		$this->assertSame( array( 3, 1, 2 ), Quiz_Matcher::choose( $pool, $selected, 6 ), 'A candidate listed twice counts once.' );
		$this->assertSame( array(), Quiz_Matcher::choose( array(), $selected, 3 ) );
	}
}
