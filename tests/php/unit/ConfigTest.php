<?php
/**
 * Config schema: defaults, bounds, clamps and validation.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder\Tests\Unit;

defined( 'ABSPATH' ) || exit;

use MixMax\BoxBuilder\Autoloader;
use MixMax\BoxBuilder\Campaigns\Config;
use PHPUnit\Framework\TestCase;

require_once dirname( __DIR__, 3 ) . '/includes/class-autoloader.php';
Autoloader::register();

/** The config is the one contract between the editor, REST, storefront and pricing. */
class ConfigTest extends TestCase {
	/** Garbage in always gives a complete default config out. */
	public function test_non_array_input_gives_defaults() {
		foreach ( array( null, 'x', 12, true ) as $input ) {
			$this->assertSame( Config::defaults(), Config::sanitize( $input ) );
		}
	}

	/** Sanitizing a sanitized config changes nothing. */
	public function test_sanitize_is_idempotent() {
		$once = Config::sanitize(
			array(
				'type'   => 'fixed',
				'sizes'  => array(
					array(
						'qty'           => 6,
						'discount_type' => 'box_price',
						'value'         => '19.999',
						'tag'           => 'best_value',
					),
				),
				'design' => array( 'headline' => '  Mix  <b>6</b>  ' ),
			)
		);
		$this->assertSame( $once, Config::sanitize( $once ) );
		$this->assertSame( $once, Config::sanitize( array(), $once ) );
	}

	/** Unknown enum values fall back instead of being stored. */
	public function test_enums_reject_unknown_values() {
		$config = Config::sanitize(
			array(
				'type'     => 'mystery',
				'products' => array(
					'source' => 'sql',
					'order'  => 'random',
				),
				'design'   => array(
					'layout' => 'floating',
					'accent' => 'pink',
					'theme'  => 'sepia',
				),
			)
		);
		$this->assertSame( 'tiered', $config['type'] );
		$this->assertSame( 'manual', $config['products']['source'] );
		$this->assertSame( 'manual', $config['products']['order'] );
		$this->assertSame( 'default', $config['design']['layout'] );
		$this->assertSame( 'max', $config['design']['accent'] );
		$this->assertSame( 'light', $config['design']['theme'] );
	}

	/** Custom colours are stored as #rrggbb; anything else keeps the previous colour. */
	public function test_design_colors() {
		$config = Config::sanitize(
			array(
				'design' => array(
					'accent'        => 'custom',
					'accent_color'  => '#ABC',
					'theme'         => 'custom',
					'theme_canvas'  => 'url(evil)',
					'theme_surface' => '13293D',
				),
			)
		);
		$this->assertSame( 'custom', $config['design']['accent'] );
		$this->assertSame( '#aabbcc', $config['design']['accent_color'] );
		$this->assertSame( 'custom', $config['design']['theme'] );
		$this->assertSame( '#f5f5f2', $config['design']['theme_canvas'] );
		$this->assertSame( '#13293d', $config['design']['theme_surface'] );
	}

	/** Box numbers are clamped to their documented ranges. */
	public function test_box_bounds() {
		$box = Config::sanitize( array( 'box' => array( 'capacity' => 500, 'min_items' => 99, 'max_per_product' => 0 ) ) )['box']; // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
		$this->assertSame( 48, $box['capacity'] );
		$this->assertSame( 48, $box['min_items'] );
		$this->assertSame( 1, $box['max_per_product'] );

		$box = Config::sanitize( array( 'box' => array( 'capacity' => -4, 'min_items' => 'abc' ) ) )['box']; // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
		$this->assertSame( 1, $box['capacity'] );
		$this->assertSame( 1, $box['min_items'] );
	}

	/** The per-box coupon switch is a strict boolean and survives partial saves. */
	public function test_box_coupon_rule() {
		$config = Config::sanitize( array( 'box' => array( 'allow_coupons' => 'yes' ) ) );
		$this->assertTrue( $config['box']['allow_coupons'] );
		$this->assertTrue( Config::sanitize( array(), $config )['box']['allow_coupons'] );
		$this->assertFalse( Config::sanitize( array( 'box' => array( 'allow_coupons' => 'no' ) ), $config )['box']['allow_coupons'] );
	}

	/** Lowering the capacity re-clamps what depends on it. */
	public function test_capacity_reclamps_dependants() {
		$base   = Config::sanitize(
			array(
				'box'      => array(
					'capacity'        => 12,
					'min_items'       => 8,
					'max_per_product' => 10,
				),
				'tiers'    => array(
					array(
						'qty'           => 4,
						'discount_type' => 'percent',
						'value'         => 10,
					),
					array(
						'qty'           => 12,
						'discount_type' => 'percent',
						'value'         => 25,
					),
				),
				'products' => array( 'caps' => array( 5 => 10 ) ),
			)
		);
		$config = Config::sanitize( array( 'box' => array( 'capacity' => 6 ) ), $base );
		$this->assertSame( 6, $config['box']['min_items'] );
		$this->assertSame( 6, $config['box']['max_per_product'] );
		$this->assertSame( array( 4, 6 ), array_column( $config['tiers'], 'qty' ) );
		$this->assertSame( array( 5 => 6 ), $config['products']['caps'] );
	}

	/** Tiers are sorted, unique by quantity, limited to six and bounded. */
	public function test_tiers_sort_dedupe_and_limit() {
		$rows   = array(
			array(
				'qty'           => 12,
				'discount_type' => 'percent',
				'value'         => 25,
			),
			array(
				'qty'           => 4,
				'discount_type' => 'percent',
				'value'         => 10,
			),
			array(
				'qty'           => 4,
				'discount_type' => 'percent',
				'value'         => 99,
			),
			'not a row',
			array(
				'qty'           => 6,
				'discount_type' => 'percent',
				'value'         => 150,
			),
			array(
				'qty'           => 5,
				'discount_type' => 'weird',
				'value'         => -3,
			),
		);
		$config = Config::sanitize( array( 'tiers' => $rows ) );

		$this->assertSame( array( 4, 5, 6, 12 ), array_column( $config['tiers'], 'qty' ) );
		// The first of two tiers with the same quantity wins.
		$this->assertSame( 10, $config['tiers'][0]['value'] );
		// An unknown discount type becomes percent; negative values become zero.
		$this->assertSame( 'percent', $config['tiers'][1]['discount_type'] );
		$this->assertSame( 0, $config['tiers'][1]['value'] );
		// Percent is capped at 90.
		$this->assertSame( 90, $config['tiers'][2]['value'] );

		$many = array();
		for ( $i = 1; $i <= 10; $i++ ) {
			$many[] = array(
				'qty'           => $i,
				'discount_type' => 'percent',
				'value'         => $i,
			);
		}
		$this->assertCount( 6, Config::sanitize( array( 'tiers' => $many ) )['tiers'] );
	}

	/** Tier quantities beyond the capacity are clamped, then deduplicated. */
	public function test_tier_quantities_clamp_to_capacity() {
		$config = Config::sanitize(
			array(
				'box'   => array( 'capacity' => 6 ),
				'tiers' => array(
					array(
						'qty'           => 8,
						'discount_type' => 'percent',
						'value'         => 10,
					),
					array(
						'qty'           => 20,
						'discount_type' => 'percent',
						'value'         => 20,
					),
				),
			)
		);
		$this->assertSame( array( 6 ), array_column( $config['tiers'], 'qty' ) );
		$this->assertSame( 10, $config['tiers'][0]['value'] );
	}

	/** Fixed-box sizes keep a tag from the allowed list. */
	public function test_sizes_carry_a_valid_tag() {
		$config = Config::sanitize(
			array(
				'sizes' => array(
					array(
						'qty'           => 6,
						'discount_type' => 'percent',
						'value'         => 15,
						'tag'           => 'popular',
					),
					array(
						'qty'           => 4,
						'discount_type' => 'percent',
						'value'         => 10,
						'tag'           => '<script>',
					),
				),
			)
		);
		$this->assertSame( array( 4, 6 ), array_column( $config['sizes'], 'qty' ) );
		$this->assertSame( array( '', 'popular' ), array_column( $config['sizes'], 'tag' ) );
	}

	/** Free text is stripped of markup and clamped to its documented length. */
	public function test_text_length_clamps() {
		$config = Config::sanitize(
			array(
				'design' => array(
					'headline'  => str_repeat( 'a', 200 ),
					'intro'     => str_repeat( 'b', 500 ),
					'sticker'   => str_repeat( 'c', 60 ),
					'cta_label' => "<b>Add</b>\n\tbox " . str_repeat( 'd', 60 ),
				),
			)
		)['design'];
		$this->assertSame( 80, strlen( $config['headline'] ) );
		$this->assertSame( 240, strlen( $config['intro'] ) );
		$this->assertSame( 24, strlen( $config['sticker'] ) );
		$this->assertSame( 32, strlen( $config['cta_label'] ) );
		$this->assertStringStartsWith( 'Add box ddd', $config['cta_label'] );
	}

	/** Length is counted in characters, not bytes. */
	public function test_text_clamp_counts_characters() {
		$text = Config::sanitize( array( 'design' => array( 'sticker' => str_repeat( 'é', 40 ) ) ) )['design']['sticker'];
		$this->assertSame( 24, mb_strlen( $text ) );
	}

	/** Columns accept 0, 3, 4 and 5 only. */
	public function test_columns() {
		$this->assertSame( 4, Config::sanitize( array( 'design' => array( 'columns' => '4' ) ) )['design']['columns'] );
		$this->assertSame( 0, Config::sanitize( array( 'design' => array( 'columns' => 7 ) ) )['design']['columns'] );
	}

	/** Product ids are unique positive integers; caps are bounded by the capacity. */
	public function test_products() {
		$products = Config::sanitize(
			array(
				'box'      => array( 'capacity' => 6 ),
				'products' => array(
					'ids'      => array( '5', 5, 0, -3, 'x', 9, 12 ),
					'term_ids' => array( 3, '3', 4 ),
					'caps'     => array(
						9  => 99,
						12 => 'many',
						0  => 2,
					),
				),
			)
		)['products'];
		$this->assertSame( array( 5, 9, 12 ), $products['ids'] );
		$this->assertSame( array( 3, 4 ), $products['term_ids'] );
		$this->assertSame( array( 9 => 6 ), $products['caps'] );

		$ids = Config::sanitize( array( 'products' => array( 'ids' => range( 1, 300 ) ) ) )['products']['ids'];
		$this->assertCount( 200, $ids );
	}

	/** Dates are normalised to UTC; bad dates become null; the countdown is bounded. */
	public function test_schedule() {
		$schedule = Config::sanitize(
			array(
				'schedule' => array(
					'start'          => '2026-11-01T09:00:00+02:00',
					'end'            => 'not a date',
					'countdown_days' => 99,
				),
			)
		)['schedule'];
		$this->assertSame( '2026-11-01T07:00:00Z', $schedule['start'] );
		$this->assertNull( $schedule['end'] );
		$this->assertSame( 30, $schedule['countdown_days'] );

		$schedule = Config::sanitize( array( 'schedule' => array( 'end' => '2026-12-24 23:59:00' ) ) )['schedule'];
		$this->assertSame( '2026-12-24T23:59:00Z', $schedule['end'] );
		$this->assertNull( Config::sanitize( array( 'schedule' => array( 'start' => '' ) ) )['schedule']['start'] );
	}

	/** Ladder colours default to the stock look and only take #rrggbb values. */
	public function test_ladder_colors() {
		$design = Config::sanitize( array() )['design'];
		$this->assertSame( 'default', $design['ladder'] );
		$this->assertSame( '#f04e12', $design['ladder_top'] );

		$design = Config::sanitize(
			array(
				'design' => array(
					'ladder'          => 'custom',
					'ladder_top'      => '#8F2400',
					'ladder_top_text' => 'red',
				),
			)
		)['design'];
		$this->assertSame( 'custom', $design['ladder'] );
		$this->assertSame( '#8f2400', $design['ladder_top'] );
		$this->assertSame( '#141414', $design['ladder_top_text'] );
		$this->assertSame( 'default', Config::sanitize( array( 'design' => array( 'ladder' => 'rainbow' ) ) )['design']['ladder'] );
	}

	/** Countdown colours default to the stock pill and only take #rrggbb values. */
	public function test_countdown_colors() {
		$design = Config::sanitize( array() )['design'];
		$this->assertSame( 'default', $design['countdown'] );
		$this->assertSame( '#ffd23f', $design['countdown_bg'] );

		$design = Config::sanitize(
			array(
				'design' => array(
					'countdown'      => 'custom',
					'countdown_bg'   => '#1F3A93',
					'countdown_text' => 'nope',
				),
			)
		)['design'];
		$this->assertSame( 'custom', $design['countdown'] );
		$this->assertSame( '#1f3a93', $design['countdown_bg'] );
		$this->assertSame( '#141414', $design['countdown_text'] );
	}

	/** The redesigned style schema accepts only documented values. */
	public function test_design_settings_are_sanitized() {
		$design = Config::sanitize(
			array(
				'design' => array(
					'template' => 'unknown',
					'colors'   => array(
						'accent'     => 'red',
						'background' => 'var(--wp--preset--color--base)',
					),
					'buttons'  => array( 'style' => 'glow' ),
					'advanced' => array(
						'custom_css' => '</style>' . str_repeat( 'a', 11000 ),
					),
				),
			)
		)['design'];

		$this->assertSame( 'spotlight', $design['template'] );
		$this->assertSame( '', $design['colors']['accent'] );
		$this->assertSame( 'var(--wp--preset--color--base)', $design['colors']['background'] );
		$this->assertSame( 'fill', $design['buttons']['style'] );
		$this->assertStringNotContainsString( '</style>', $design['advanced']['custom_css'] );
		$this->assertLessThanOrEqual( 10240, strlen( $design['advanced']['custom_css'] ) );
	}

	/** Custom CSS that loads anything is refused, escaped or not; plain CSS is kept. */
	public function test_custom_css_refuses_loading_even_when_escaped() {
		$css = static function ( $value ) {
			return Config::sanitize( array( 'design' => array( 'advanced' => array( 'custom_css' => $value ) ) ) )['design']['advanced']['custom_css'];
		};
		foreach ( array(
			'background:url(https://x.test/a.png)',
			'background:\75rl(https://x.test/a.png)',
			'background:\000075 rl(https://x.test/a.png)',
			'background:u\rl(https://x.test/a.png)',
			'background:URL (https://x.test/a.png)',
			'background:image-set("https://x.test/a.png" 1x)',
			'background:-webkit-image-set("https://x.test/a.png" 1x)',
			'@\69mport "https://x.test/a.css";',
			'content:src("https://x.test/a.png")',
		) as $bad ) {
			$this->assertSame( '', $css( $bad ), $bad );
		}
		$this->assertSame( 'color:#f00;background-image:linear-gradient(red,blue);content:"\201C"', $css( 'color:#f00;background-image:linear-gradient(red,blue);content:"\201C"' ) );
		$this->assertSame( 'border-image-width:2px', $css( 'border-image-width:2px' ) );
	}

	/** A caps value that is not a list is ignored instead of raising a PHP warning. */
	public function test_caps_must_be_a_list() {
		$this->assertSame( array(), Config::sanitize( array( 'products' => array( 'caps' => 'x' ) ) )['products']['caps'] );
		$this->assertSame( array(), Config::sanitize( array( 'products' => array( 'caps' => 5 ) ) )['products']['caps'] );
	}

	/** An always-on campaign with a countdown needs its own countdown time to go live. */
	public function test_countdown_end() {
		$config = Config::sanitize( array( 'schedule' => array( 'countdown_days' => 7 ) ) );
		$this->assertNull( $config['schedule']['countdown_end'] );
		$this->assertContains( 'countdown_end_required', array_column( Config::validate( $config ), 'code' ) );

		$config = Config::sanitize( array( 'schedule' => array( 'countdown_end' => '2026-12-24T09:00:00+02:00' ) ), $config );
		$this->assertSame( '2026-12-24T07:00:00Z', $config['schedule']['countdown_end'] );
		$this->assertNotContains( 'countdown_end_required', array_column( Config::validate( $config ), 'code' ) );

		$config = Config::sanitize(
			array(
				'schedule' => array(
					'countdown_days' => 7,
					'end'            => '2026-12-24T00:00:00Z',
				),
			)
		);
		$this->assertNotContains( 'countdown_end_required', array_column( Config::validate( $config ), 'code' ) );
	}

	/** Money values are never negative and keep four decimals at most. */
	public function test_money() {
		$config = Config::sanitize(
			array(
				'bundle' => array(
					'qty'   => 5,
					'price' => '24.99999',
				),
				'extras' => array(
					'gift_message' => 'yes',
					'gift_wrap'    => array(
						'enabled' => 'true',
						'fee'     => -4,
					),
				),
			)
		);
		$this->assertSame( 25, $config['bundle']['price'] );
		$this->assertSame( 0, $config['extras']['gift_wrap']['fee'] );
		$this->assertTrue( $config['extras']['gift_message'] );
		$this->assertTrue( $config['extras']['gift_wrap']['enabled'] );
		$this->assertSame( 4.5, Config::sanitize( array( 'extras' => array( 'gift_wrap' => array( 'fee' => '4.50' ) ) ) )['extras']['gift_wrap']['fee'] );
	}

	/** A partial config merges onto the saved one, section by section. */
	public function test_partial_merge_keeps_other_keys() {
		$base   = Config::sanitize(
			array(
				'design' => array(
					'headline' => 'Keep me',
					'columns'  => 4,
				),
			)
		);
		$config = Config::sanitize( array( 'design' => array( 'columns' => 3 ) ), $base );
		$this->assertSame( 'Keep me', $config['design']['headline'] );
		$this->assertSame( 3, $config['design']['columns'] );
	}

	/** A blank tiered campaign is not ready to go live. */
	public function test_validate_flags_a_blank_campaign() {
		$errors = Config::validate( Config::defaults() );
		$codes  = array_column( $errors, 'code' );
		$this->assertContains( 'tiers_required', $codes );
		$this->assertContains( 'products_required', $codes );
	}

	/** A complete campaign has no errors. */
	public function test_validate_accepts_a_complete_campaign() {
		$config = Config::sanitize(
			array(
				'tiers'    => array(
					array(
						'qty'           => 4,
						'discount_type' => 'percent',
						'value'         => 10,
					),
				),
				'products' => array( 'ids' => array( 11 ) ),
			)
		);
		$this->assertSame( array(), Config::validate( $config ) );
	}

	/** A hand-picked list too short for the box, with no repeats, can never be filled. */
	public function test_validate_flags_a_box_the_products_cannot_fill() {
		$input  = array(
			'type'     => 'fixed',
			'sizes'    => array(
				array(
					'qty'           => 4,
					'discount_type' => 'percent',
					'value'         => 10,
				),
				array(
					'qty'           => 6,
					'discount_type' => 'percent',
					'value'         => 15,
				),
			),
			'box'      => array(
				'capacity'         => 6,
				'allow_duplicates' => false,
			),
			'products' => array( 'ids' => array( 1, 2, 3, 4, 5 ) ),
		);
		$errors = Config::validate( Config::sanitize( $input ) );
		$this->assertSame( array( 'box.allow_duplicates' ), array_column( $errors, 'path' ) );
		$this->assertSame( array( 'not_enough_products' ), array_column( $errors, 'code' ) );

		$input['box']['allow_duplicates'] = true;
		$input['box']['max_per_product']  = 2;
		$this->assertSame( array(), Config::validate( Config::sanitize( $input ) ) );

		$input['products']                = array(
			'source'   => 'category',
			'term_ids' => array( 3 ),
		);
		$input['box']['allow_duplicates'] = false;
		$this->assertSame( array(), Config::validate( Config::sanitize( $input ) ), 'Category lists are not counted.' );
	}

	/** The step-by-step flow and the gift note options are opt-in. */
	public function test_flow_and_gift_note() {
		$config = Config::sanitize( array() );
		$this->assertSame( 'page', $config['design']['flow'] );
		$this->assertSame(
			array(
				'names'       => false,
				'hide_prices' => false,
			),
			$config['extras']['gift_note']
		);

		$config = Config::sanitize(
			array(
				'design' => array( 'flow' => 'steps' ),
				'extras' => array( 'gift_note' => array( 'names' => '1' ) ),
			)
		);
		$this->assertSame( 'steps', $config['design']['flow'] );
		$this->assertTrue( $config['extras']['gift_note']['names'] );
		$this->assertFalse( $config['extras']['gift_note']['hide_prices'] );
		$this->assertSame( 'page', Config::sanitize( array( 'design' => array( 'flow' => 'wizard' ) ) )['design']['flow'] );
	}

	/** A curated set keeps its discount and only required ids that are in the product list. */
	public function test_curated_set() {
		$this->assertSame(
			array(
				'discount_type' => 'percent',
				'value'         => 10,
				'required'      => array(),
			),
			Config::sanitize( array() )['curated'],
			'A stored config without a curated block gets the default.'
		);

		$config = Config::sanitize(
			array(
				'type'     => 'curated',
				'products' => array( 'ids' => array( 11, 12, 13 ) ),
				'curated'  => array(
					'discount_type' => 'percent',
					'value'         => 150,
					'required'      => array( 12, 99, 'x', 12 ),
				),
			)
		);
		$this->assertSame( 'curated', $config['type'] );
		$this->assertSame( 90.0, (float) $config['curated']['value'], 'Percent is capped.' );
		$this->assertSame( array( 12 ), $config['curated']['required'] );
		$this->assertSame( array(), Config::validate( $config ) );
		$this->assertSame( $config, Config::sanitize( $config ) );

		$money = Config::sanitize(
			array(
				'curated' => array(
					'discount_type' => 'box_price',
					'value'         => '24.50',
				),
			)
		);
		$this->assertSame( 'box_price', $money['curated']['discount_type'] );
		$this->assertEquals( 24.5, $money['curated']['value'] );
	}

	/** A frequently-bought-together box has defaults, and clamps what it is given. */
	public function test_fbt_defaults_and_sanitizing() {
		$this->assertContains( 'fbt', Config::TYPES );
		$this->assertSame(
			array(
				'anchors'  => array(),
				'source'   => 'auto',
				'ids'      => array(),
				'max'      => 3,
				'position' => 'after',
				'title'    => '',
			),
			Config::sanitize( array() )['fbt'],
			'A stored config without an fbt block gets the default.'
		);

		$config = Config::sanitize(
			array(
				'type' => 'fbt',
				'fbt'  => array(
					'anchors'  => array( 5, '7', 5, 'x', -2 ),
					'source'   => 'manual',
					'ids'      => array( 9, 8, 9, 0 ),
					'max'      => 9,
					'position' => 'before',
					'title'    => '<b>Pairs well</b> ' . str_repeat( 'a', 100 ),
				),
			)
		);
		$this->assertSame( 'fbt', $config['type'] );
		$this->assertSame( array( 5, 7 ), $config['fbt']['anchors'] );
		$this->assertSame( 'manual', $config['fbt']['source'] );
		$this->assertSame( array( 9, 8 ), $config['fbt']['ids'] );
		$this->assertSame( 4, $config['fbt']['max'] );
		$this->assertSame( 'before', $config['fbt']['position'] );
		$this->assertSame( 80, strlen( $config['fbt']['title'] ) );
		$this->assertStringStartsWith( 'Pairs well', $config['fbt']['title'] );
		$this->assertSame( $config, Config::sanitize( $config ) );

		$this->assertSame( 2, Config::sanitize( array( 'fbt' => array( 'max' => 0 ) ) )['fbt']['max'] );
		$this->assertSame( 2, Config::sanitize( array( 'fbt' => array( 'max' => 'many' ) ) )['fbt']['max'] );
		$bad = Config::sanitize(
			array(
				'fbt' => array(
					'source'   => 'tags',
					'position' => 'middle',
				),
			)
		)['fbt'];
		$this->assertSame( 'auto', $bad['source'] );
		$this->assertSame( 'after', $bad['position'] );
	}

	/** A frequently-bought-together box needs a product page, suggestions it can show and a discount tier. */
	public function test_validate_fbt() {
		$codes = static function ( $input ) {
			return array_column( Config::validate( Config::sanitize( $input ) ), 'code' );
		};
		$tiers = array(
			array(
				'qty'           => 2,
				'discount_type' => 'percent',
				'value'         => 5,
			),
			array(
				'qty'           => 3,
				'discount_type' => 'percent',
				'value'         => 10,
			),
		);
		$base  = array(
			'type'  => 'fbt',
			'tiers' => $tiers,
			'fbt'   => array( 'anchors' => array( 5 ) ),
		);
		$this->assertSame( array(), $codes( $base ), 'No product list is needed.' );

		$no_anchor                   = $base;
		$no_anchor['fbt']['anchors'] = array();
		$this->assertSame( array( 'fbt_no_anchor' ), $codes( $no_anchor ) );

		$manual                  = $base;
		$manual['fbt']['source'] = 'manual';
		$this->assertSame( array( 'fbt_no_suggestions' ), $codes( $manual ) );
		$manual['fbt']['ids'] = array( 9 );
		$this->assertSame( array(), $codes( $manual ) );

		$no_tiers          = $base;
		$no_tiers['tiers'] = array();
		$this->assertSame( array( 'tiers_required' ), $codes( $no_tiers ) );
	}

	/** A curated set needs a discount, hand-picked products and at least two items. */
	public function test_validate_curated() {
		$codes = static function ( $input ) {
			return array_column( Config::validate( Config::sanitize( $input ) ), 'code' );
		};
		$base  = array(
			'type'     => 'curated',
			'products' => array( 'ids' => array( 1, 2 ) ),
		);
		$this->assertSame( array(), $codes( $base ) );

		$this->assertSame( array( 'discount_required' ), $codes( $base + array( 'curated' => array( 'value' => 0 ) ) ) );

		$one             = $base;
		$one['products'] = array( 'ids' => array( 1 ) );
		$this->assertSame( array( 'not_enough_products' ), $codes( $one ) );

		$none             = $base;
		$none['products'] = array( 'ids' => array() );
		$this->assertSame( array( 'products_required' ), $codes( $none ) );

		$terms             = $base;
		$terms['products'] = array(
			'source'   => 'category',
			'term_ids' => array( 4 ),
		);
		$this->assertSame( array( 'curated_manual_only' ), $codes( $terms ) );

		// Tiers left over from another type are not checked for a curated set.
		$this->assertSame(
			array(),
			$codes(
				$base + array(
					'tiers' => array(
						array(
							'qty'           => 3,
							'discount_type' => 'percent',
							'value'         => 10,
						),
					),
				)
			)
		);
	}

	/** Each type has its own required parts. */
	public function test_validate_per_type() {
		$fixed = Config::sanitize(
			array(
				'type'     => 'fixed',
				'products' => array(
					'source'   => 'category',
					'term_ids' => array( 2 ),
				),
			)
		);
		$this->assertSame( array( 'sizes_required' ), array_column( Config::validate( $fixed ), 'code' ) );

		$bundle = Config::sanitize(
			array(
				'type'     => 'bundle',
				'products' => array( 'ids' => array( 1 ) ),
			)
		);
		$this->assertSame( array( 'price_required' ), array_column( Config::validate( $bundle ), 'code' ) );
		$bundle['bundle']['price'] = 18;
		$this->assertSame( array(), Config::validate( $bundle ) );

		$tag = Config::sanitize(
			array(
				'tiers'    => array(
					array(
						'qty'           => 4,
						'discount_type' => 'percent',
						'value'         => 10,
					),
				),
				'products' => array( 'source' => 'tag' ),
			)
		);
		$this->assertSame( array( 'terms_required' ), array_column( Config::validate( $tag ), 'code' ) );
	}

	/** Validation catches problems that bypass sanitizing, and the schedule order. */
	public function test_validate_catches_unsanitized_input() {
		$config                    = Config::sanitize(
			array(
				'tiers'    => array(
					array(
						'qty'           => 4,
						'discount_type' => 'percent',
						'value'         => 10,
					),
				),
				'products' => array( 'ids' => array( 1 ) ),
				'schedule' => array(
					'start' => '2026-12-01T00:00:00Z',
					'end'   => '2026-11-01T00:00:00Z',
				),
			)
		);
		$config['tiers'][1]        = array(
			'qty'           => 3,
			'discount_type' => 'percent',
			'value'         => 95,
		);
		$config['box']['capacity'] = 2;
		$codes                     = array_column( Config::validate( $config ), 'code' );
		$this->assertContains( 'qty_not_ascending', $codes );
		$this->assertContains( 'qty_over_capacity', $codes );
		$this->assertContains( 'percent_too_high', $codes );
		$this->assertContains( 'end_before_start', $codes );
	}

	/**
	 * The free gift is off by default, clamps to the box and needs a product to go live.
	 */
	public function test_free_gift() {
		$this->assertFalse( Config::defaults()['extras']['free_gift']['enabled'] );

		$config = Config::sanitize(
			array(
				'box'    => array( 'capacity' => 6 ),
				'extras' => array(
					'free_gift' => array(
						'enabled'    => '1',
						'product_id' => '42',
						'min_items'  => 99,
					),
				),
			)
		);
		$this->assertSame(
			array(
				'enabled'    => true,
				'product_id' => 42,
				'min_items'  => 6,
			),
			$config['extras']['free_gift']
		);
		$this->assertSame( 0, Config::sanitize( array( 'extras' => array( 'free_gift' => array( 'product_id' => -3 ) ) ) )['extras']['free_gift']['product_id'] );

		$config['extras']['free_gift']['product_id'] = 0;
		$this->assertContains( 'gift_product_required', array_column( Config::validate( $config ), 'code' ) );
		$config['extras']['free_gift']['enabled'] = false;
		$this->assertNotContains( 'gift_product_required', array_column( Config::validate( $config ), 'code' ) );
	}

	/** The headline and intro are shown by default and can be hidden one at a time. */
	public function test_headline_and_intro_can_be_hidden() {
		$defaults = Config::defaults()['design']['content'];
		$this->assertTrue( $defaults['show_headline'] );
		$this->assertTrue( $defaults['show_intro'] );

		$config = Config::sanitize( array( 'design' => array( 'content' => array( 'show_headline' => false ) ) ) );
		$this->assertFalse( $config['design']['content']['show_headline'] );
		$this->assertTrue( $config['design']['content']['show_intro'] );

		$config = Config::sanitize( array( 'design' => array( 'content' => array( 'show_intro' => '0' ) ) ), $config );
		$this->assertFalse( $config['design']['content']['show_headline'] );
		$this->assertFalse( $config['design']['content']['show_intro'] );
	}

	/** A quiz has defaults, clamps what it is given and makes up missing ids. */
	public function test_quiz_defaults_and_sanitizing() {
		$this->assertContains( 'quiz', Config::TYPES );
		$this->assertSame(
			array(
				'questions'     => array(),
				'size'          => 3,
				'fallback'      => array(),
				'pins'          => array(),
				'discount_type' => 'percent',
				'value'         => 10,
				'intro'         => '',
			),
			Config::sanitize( array() )['quiz'],
			'A stored config without a quiz block gets the default.'
		);

		$answers = static function ( $count ) {
			$out = array();
			for ( $i = 0; $i < $count; $i++ ) {
				$out[] = array( 'label' => 'Answer ' . $i );
			}
			return $out;
		};
		$config  = Config::sanitize(
			array(
				'type' => 'quiz',
				'quiz' => array(
					'size'          => 99,
					'value'         => 150,
					'intro'         => str_repeat( 'x', 200 ),
					'fallback'      => array( 5, '7', 5, 'x', -1 ),
					'discount_type' => 'box_price',
					'questions'     => array(
						array(
							'id'      => 'Q One!',
							'text'    => str_repeat( 'q', 200 ),
							'answers' => $answers( 8 ),
						),
						'not a question',
						array(
							'id'      => 'Q1',
							'text'    => 'Dup id',
							'answers' => array(
								array(
									'id'        => 'a1',
									'label'     => str_repeat( 'l', 90 ),
									'terms'     => array( 4, '4', 9, 'x', 0 ),
									'price_min' => '30',
									'price_max' => '10',
									'image_id'  => '-5',
								),
								array(
									'id'    => 'a1',
									'label' => 'Same id',
								),
							),
						),
						array( 'text' => 'Three' ),
						array( 'text' => 'Four' ),
						array( 'text' => 'Five' ),
						array( 'text' => 'Six, dropped' ),
					),
				),
			)
		);
		$quiz    = $config['quiz'];

		$this->assertSame( 6, $quiz['size'], 'The size is clamped.' );
		$this->assertSame( 'percent', $quiz['discount_type'], 'A quiz has no box price.' );
		$this->assertSame( 90.0, (float) $quiz['value'], 'Percent is capped.' );
		$this->assertSame( 160, strlen( $quiz['intro'] ) );
		$this->assertSame( array( 5, 7 ), $quiz['fallback'] );
		$this->assertCount( 5, $quiz['questions'], 'Extra questions are dropped.' );

		$first = $quiz['questions'][0];
		$this->assertSame( 'qone', $first['id'], 'An id is lowercased and cleaned.' );
		$this->assertSame( 160, strlen( $first['text'] ) );
		$this->assertCount( 6, $first['answers'], 'Extra answers are dropped.' );
		$this->assertSame( array( 'a1', 'a2', 'a3', 'a4', 'a5', 'a6' ), array_column( $first['answers'], 'id' ), 'Missing answer ids are made up.' );

		$second = $quiz['questions'][1];
		$this->assertSame( 'q1', $second['id'], 'The not-a-question row was skipped.' );
		$this->assertSame( 60, strlen( $second['answers'][0]['label'] ) );
		$this->assertSame( array( 4, 9 ), $second['answers'][0]['terms'] );
		$this->assertSame( 0, $second['answers'][0]['image_id'] );
		$this->assertSame( 10, $second['answers'][0]['price_min'], 'A reversed price band is swapped.' );
		$this->assertSame( 30, $second['answers'][0]['price_max'] );
		$this->assertSame( array( 'a7', 'a8' ), array_column( $second['answers'], 'id' ) );
		$this->assertNotContains( $second['answers'][1]['id'], array_column( $first['answers'], 'id' ), 'Answer ids are unique across the quiz.' );

		$ids = array_column( $quiz['questions'], 'id' );
		$this->assertSame( count( $ids ), count( array_unique( $ids ) ) );
		$this->assertSame( $config, Config::sanitize( $config ), 'Sanitizing again changes nothing.' );

		$short = Config::sanitize( array( 'quiz' => array( 'size' => 0 ) ) );
		$this->assertSame( 1, $short['quiz']['size'] );
	}

	/** A fixed amount is kept, and a pin is kept only when it names known answers and products. */
	public function test_quiz_pins_and_amounts() {
		$input  = array(
			'type' => 'quiz',
			'quiz' => array(
				'discount_type' => 'fixed_amount',
				'value'         => '4.50',
				'questions'     => array(
					array(
						'text'    => 'One',
						'answers' => array(
							array(
								'id'    => 'a1',
								'label' => 'A',
							),
							array(
								'id'    => 'a2',
								'label' => 'B',
							),
						),
					),
					array(
						'text'    => 'Two',
						'answers' => array(
							array(
								'id'    => 'a3',
								'label' => 'C',
							),
							array(
								'id'    => 'a4',
								'label' => 'D',
							),
						),
					),
				),
				'pins'          => array(
					array(
						'answers' => array( 'a1', 'a4' ),
						'ids'     => array( 11, '12', 11, 0, 13, 14, 15, 16, 17 ),
					),
					array(
						'answers' => array( 'a4', 'a1' ),
						'ids'     => array( 99 ),
					),
					array(
						'answers' => array( 'a1', 'nope' ),
						'ids'     => array( 5 ),
					),
					array(
						'answers' => array( 'a2', 'a3' ),
						'ids'     => array(),
					),
					'junk',
				),
			),
		);
		$config = Config::sanitize( $input );

		$this->assertSame( 'fixed_amount', $config['quiz']['discount_type'] );
		$this->assertEquals( 4.5, $config['quiz']['value'] );
		$this->assertSame(
			array(
				array(
					'answers' => array( 'a1', 'a4' ),
					'ids'     => array( 11, 12, 13, 14, 15, 16 ),
				),
			),
			$config['quiz']['pins'],
			'Pins keep known answers and at most six products; a repeated combination, an unknown answer and an empty pin are dropped.'
		);
	}

	/** A quiz needs a question with two labelled answers, and a discount. */
	public function test_validate_quiz() {
		$codes = static function ( $input ) {
			return array_column( Config::validate( Config::sanitize( $input ) ), 'code' );
		};
		$ok    = array(
			'type' => 'quiz',
			'quiz' => array(
				'questions' => array(
					array(
						'text'    => 'Which?',
						'answers' => array(
							array( 'label' => 'This' ),
							array( 'label' => 'That' ),
						),
					),
				),
			),
		);
		$this->assertSame( array(), $codes( $ok ), 'A quiz needs no product list.' );

		$this->assertSame( array( 'quiz_no_questions' ), $codes( array( 'type' => 'quiz' ) ) );

		$one                                    = $ok;
		$one['quiz']['questions'][0]['answers'] = array( array( 'label' => 'Only one' ) );
		$this->assertSame( array( 'quiz_no_questions' ), $codes( $one ) );

		$blank                                      = $ok;
		$blank['quiz']['questions'][0]['answers'][] = array( 'label' => '' );
		$this->assertSame( array( 'quiz_answer_label' ), $codes( $blank ), 'A question stays valid while a blank answer is flagged.' );

		$no_text                                 = $ok;
		$no_text['quiz']['questions'][0]['text'] = '';
		$this->assertSame( array( 'quiz_no_questions' ), $codes( $no_text ) );

		$free                  = $ok;
		$free['quiz']['value'] = 0;
		$this->assertSame( array( 'discount_required' ), $codes( $free ) );

		$active = Config::active_questions( Config::sanitize( $blank )['quiz'] );
		$this->assertCount( 1, $active );
		$this->assertCount( 2, $active[0]['answers'], 'Blank answers are not asked.' );
	}
}
