-- MySQL dump 10.13  Distrib 8.0.36, for Linux (x86_64)
--
-- Host: localhost    Database: mygamef_wp1
-- ------------------------------------------------------
-- Server version	8.0.36
--
-- SYNTHETIC FIXTURE — no real customer data. Mirrors the shape of a
-- SiteGround / phpMyAdmin export of the live GameFilmNow WordPress site.
-- Every deliberate mess is catalogued in fixtures/README.md.
--
-- The SQL dump is the ONLY source that carries password hashes and every
-- WooCommerce order line item, which is why the pipeline prefers it.

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;

--
-- Table structure for table `wp_users`
--

DROP TABLE IF EXISTS `wp_users`;
CREATE TABLE `wp_users` (
  `ID` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_login` varchar(60) COLLATE utf8mb4_unicode_520_ci NOT NULL DEFAULT '',
  `user_pass` varchar(255) COLLATE utf8mb4_unicode_520_ci NOT NULL DEFAULT '',
  `user_nicename` varchar(50) COLLATE utf8mb4_unicode_520_ci NOT NULL DEFAULT '',
  `user_email` varchar(100) COLLATE utf8mb4_unicode_520_ci NOT NULL DEFAULT '',
  `user_url` varchar(100) COLLATE utf8mb4_unicode_520_ci NOT NULL DEFAULT '',
  `user_registered` datetime NOT NULL DEFAULT '0000-00-00 00:00:00',
  `user_activation_key` varchar(255) COLLATE utf8mb4_unicode_520_ci NOT NULL DEFAULT '',
  `user_status` int(11) NOT NULL DEFAULT '0',
  `display_name` varchar(250) COLLATE utf8mb4_unicode_520_ci NOT NULL DEFAULT '',
  PRIMARY KEY (`ID`),
  KEY `user_login_key` (`user_login`),
  KEY `user_email` (`user_email`)
) ENGINE=InnoDB AUTO_INCREMENT=14 DEFAULT CHARSET=utf8mb4;

--
-- Dumping data for table `wp_users`
--

/*!40000 ALTER TABLE `wp_users` DISABLE KEYS */;
INSERT INTO `wp_users` VALUES
(1,'mquinn','$P$BaB3dEf9kmI0hsVADBdP17./6cA5GF/','mquinn','michael.quinn0831@gmail.com','https://www.mygamefilmnow.com','2019-03-02 14:11:00','',0,'Michael Quinn'),
(2,'staffeditor','$wp$2y$10$KIXQ8Zn4bJ5tRw3fLmDsUuQ1aB2cD3eF4gH5iJ6kL7mN8oP9qR0sT','staffeditor','editor@mygamefilmnow.com','','2021-06-14 09:02:00','',0,'GFN Editor'),
(3,'dana.riddle','$P$BQw8ErT2yTsrrB/7CJryl8/Nj.eiiL.','dana-riddle','dana.riddle@gmail.com','','2023-04-19 22:31:05','',0,'Dana Riddle'),
(4,'tcarter','$P$BZx4CvB7nZREJmX7eTWXyF249hTOXX/','tcarter','t.carter@yahoo.com','','2023-08-02 17:45:12','',0,'T. Carter'),
(5,'jsmith','$wp$2y$10$Lm9pQr2sT3uV4wX5yZ6aBeC7dE8fG9hI0jK1lM2nO3pQ4rS5tU6vW','jsmith','john.smith@outlook.com','','2024-02-11 12:00:00','',0,'John Smith'),
(6,'luis.m','$P$BLm5NbV3cGxwUwBb2mAEjAWjTZYWU91','luis-m','luis.munoz@example.com','','2024-05-30 19:20:00','',0,'Luis Muñoz'),
(7,'coachbrian','$P$BCb7HjK1p8rUcEytWe1mkBHEO315Ei/','coachbrian','brian@lakelandeagles.org','','2024-07-08 11:10:00','',0,'Coach Brian'),
(8,'mikeq2','$P$BMk2PlU8sxAG8Df17J9y1tBlqjN3pZ/','mikeq2','mike+eagles@gmail.com','','2024-09-01 08:00:00','',0,'Mike Q'),
(9,'mikeq3','$P$BMq9RtY4wg.U0M208sO8fgSEq2HM.p1','mikeq3','mike@gmail.com','','2025-01-15 08:00:00','',0,'Mike Quinlan'),
(10,'coachjen','$wp$2y$10$Nn0oP1qR2sT3uV4wX5yZ6aB7cD8eF9gH0iJ1kL2mN3oP4qR5sT6uV','coachjen','jen@winterhavenstorm.com','','2024-08-21 15:33:00','',0,'Jen Alvarez'),
(11,'zriddle','$P$BZr6TgB8hcRPJjdE2k5WGUEGqynb581','zriddle','','','2025-03-04 16:00:00','',0,'Zach Riddle (age 11)'),
(12,'oldtimer','d5f684d223f97c47583c7b02be49d364','oldtimer','oldtimer@aol.com','','2013-11-08 10:00:00','',0,'Ray Fitzgerald'),
(13,'tonya.c','$P$BZx4CvB7nZREJmX7eTWXyF249hTOXX/','tonya-c','tonya.carter@gmail.com','','2025-06-02 13:12:00','',0,'Tonya Carter');
/*!40000 ALTER TABLE `wp_users` ENABLE KEYS */;

--
-- Table structure for table `wp_usermeta`
--

DROP TABLE IF EXISTS `wp_usermeta`;
CREATE TABLE `wp_usermeta` (
  `umeta_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL DEFAULT '0',
  `meta_key` varchar(255) COLLATE utf8mb4_unicode_520_ci DEFAULT NULL,
  `meta_value` longtext COLLATE utf8mb4_unicode_520_ci,
  PRIMARY KEY (`umeta_id`),
  KEY `user_id` (`user_id`),
  KEY `meta_key` (`meta_key`(191))
) ENGINE=InnoDB AUTO_INCREMENT=60 DEFAULT CHARSET=utf8mb4;

/*!40000 ALTER TABLE `wp_usermeta` DISABLE KEYS */;
INSERT INTO `wp_usermeta` VALUES
(1,1,'first_name','Michael'),
(2,1,'last_name','Quinn'),
(3,1,'wp_capabilities','a:1:{s:13:\"administrator\";b:1;}'),
(4,2,'first_name','Sam'),
(5,2,'last_name','Ortiz'),
(6,2,'wp_capabilities','a:1:{s:12:\"shop_manager\";b:1;}'),
(7,3,'first_name','Dana'),
(8,3,'last_name','Riddle'),
(9,3,'wp_capabilities','a:1:{s:8:\"customer\";b:1;}'),
(10,3,'billing_phone','863-555-0142'),
(11,3,'billing_city','Lakeland'),
(12,3,'billing_state','FL'),
(13,3,'billing_email','dana.riddle@gmail.com'),
(14,4,'first_name','Tonya'),
(15,4,'last_name','Carter'),
(16,4,'wp_capabilities','a:1:{s:8:\"customer\";b:1;}'),
(17,4,'billing_phone','(863) 555-0199'),
(18,5,'first_name','John'),
(19,5,'last_name','Smith'),
(20,5,'wp_capabilities','a:1:{s:8:\"customer\";b:1;}'),
(21,5,'billing_phone','+1 863 555 0177'),
(22,6,'first_name','Luis'),
(23,6,'last_name','Muñoz'),
(24,6,'wp_capabilities','a:1:{s:8:\"customer\";b:1;}'),
(25,7,'first_name','Brian'),
(26,7,'last_name','Whitfield'),
(27,7,'wp_capabilities','a:2:{s:9:\"gfn_coach\";b:1;s:8:\"customer\";b:1;}'),
(28,7,'gfn_team_ids','a:1:{i:0;i:101;}'),
(29,8,'first_name','Mike'),
(30,8,'wp_capabilities','a:1:{s:8:\"customer\";b:1;}'),
(31,9,'first_name','Mike'),
(32,9,'wp_capabilities','a:1:{s:8:\"customer\";b:1;}'),
(33,10,'first_name','Jen'),
(34,10,'last_name','Alvarez'),
(35,10,'wp_capabilities','a:2:{s:9:\"gfn_coach\";b:1;s:10:\"subscriber\";b:1;}'),
(36,10,'gfn_team_ids','a:2:{i:0;i:107;i:1;i:108;}'),
(37,11,'wp_capabilities','a:1:{s:10:\"subscriber\";b:1;}'),
(38,11,'description','Player. Parent contact: dana.riddle@gmail.com'),
(39,11,'gfn_parent_email','dana.riddle@gmail.com'),
(40,11,'gfn_jersey','22'),
(41,12,'wp_capabilities','a:1:{s:10:\"subscriber\";b:1;}'),
(42,13,'first_name','Tonya'),
(43,13,'last_name','Carter'),
(44,13,'wp_capabilities','a:1:{s:8:\"customer\";b:1;}'),
(45,13,'billing_phone','863-555-0199'),
(46,1,'gfn_marketing_opt_in','1'),
(47,3,'gfn_marketing_opt_in','1'),
(48,4,'gfn_marketing_opt_in','0'),
(49,12,'gfn_marketing_opt_in','');
/*!40000 ALTER TABLE `wp_usermeta` ENABLE KEYS */;

--
-- Table structure for table `wp_terms`
--

DROP TABLE IF EXISTS `wp_terms`;
CREATE TABLE `wp_terms` (
  `term_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(200) COLLATE utf8mb4_unicode_520_ci NOT NULL DEFAULT '',
  `slug` varchar(200) COLLATE utf8mb4_unicode_520_ci NOT NULL DEFAULT '',
  `term_group` bigint(10) NOT NULL DEFAULT '0',
  PRIMARY KEY (`term_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

/*!40000 ALTER TABLE `wp_terms` DISABLE KEYS */;
INSERT INTO `wp_terms` VALUES
(20,'Mid-Florida Youth League','mid-florida-youth-league',0),
(21,'Polk County Little League','polk-county-little-league',0),
(22,'Lakeland Fall Classic 2025','lakeland-fall-classic-2025',0),
(30,'12U','12u',0),
(31,'10-U','10u',0),
(32,'Varsity','varsity',0),
(40,'Games','games',0),
(41,'Teams','teams',0),
(50,'Live Streams','live-streams',0),
(51,'Recordings','recordings',0),
(52,'Passes','passes',0),
(53,'Merch','merch',0);
/*!40000 ALTER TABLE `wp_terms` ENABLE KEYS */;

--
-- Table structure for table `wp_term_taxonomy`
--

DROP TABLE IF EXISTS `wp_term_taxonomy`;
CREATE TABLE `wp_term_taxonomy` (
  `term_taxonomy_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `term_id` bigint(20) unsigned NOT NULL DEFAULT '0',
  `taxonomy` varchar(32) COLLATE utf8mb4_unicode_520_ci NOT NULL DEFAULT '',
  `description` longtext COLLATE utf8mb4_unicode_520_ci,
  `parent` bigint(20) unsigned NOT NULL DEFAULT '0',
  `count` bigint(20) NOT NULL DEFAULT '0',
  PRIMARY KEY (`term_taxonomy_id`),
  UNIQUE KEY `term_id_taxonomy` (`term_id`,`taxonomy`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

/*!40000 ALTER TABLE `wp_term_taxonomy` DISABLE KEYS */;
INSERT INTO `wp_term_taxonomy` VALUES
(20,20,'gfn_league','Mid-Florida Youth League — season play',0,6),
(21,21,'gfn_league','',0,2),
(22,22,'gfn_league','3-day tournament, Oct 2025. Yes, a tournament living in the league taxonomy.',0,3),
(30,30,'gfn_division','',0,3),
(31,31,'gfn_division','',0,2),
(32,32,'gfn_division','',0,1),
(40,40,'category','',0,6),
(41,41,'category','',0,1),
(50,50,'product_cat','',0,2),
(51,51,'product_cat','',0,3),
(52,52,'product_cat','',0,4),
(53,53,'product_cat','',0,2);
/*!40000 ALTER TABLE `wp_term_taxonomy` ENABLE KEYS */;

--
-- Table structure for table `wp_term_relationships`
--

DROP TABLE IF EXISTS `wp_term_relationships`;
CREATE TABLE `wp_term_relationships` (
  `object_id` bigint(20) unsigned NOT NULL DEFAULT '0',
  `term_taxonomy_id` bigint(20) unsigned NOT NULL DEFAULT '0',
  `term_order` int(11) NOT NULL DEFAULT '0',
  PRIMARY KEY (`object_id`,`term_taxonomy_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

/*!40000 ALTER TABLE `wp_term_relationships` DISABLE KEYS */;
INSERT INTO `wp_term_relationships` VALUES
(101,20,0),(101,30,0),
(103,41,0),
(105,32,0),
(106,21,0),(106,31,0),
(107,20,0),
(108,20,0),(108,30,0),
(109,20,0),
(111,21,0),(111,22,0),
(201,40,0),
(202,40,0),
(203,40,0),
(204,40,0),(204,22,0),
(210,20,0),
(211,20,0),
(212,20,0),
(216,40,0),(216,22,0),
(401,50,0),(402,51,0),(403,52,0),(404,52,0),(405,52,0),(406,52,0),
(407,50,0),(410,51,0),(411,53,0),(412,53,0),(414,51,0);
/*!40000 ALTER TABLE `wp_term_relationships` ENABLE KEYS */;

--
-- Table structure for table `wp_posts`
--

DROP TABLE IF EXISTS `wp_posts`;
CREATE TABLE `wp_posts` (
  `ID` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `post_author` bigint(20) unsigned NOT NULL DEFAULT '0',
  `post_date` datetime NOT NULL DEFAULT '0000-00-00 00:00:00',
  `post_date_gmt` datetime NOT NULL DEFAULT '0000-00-00 00:00:00',
  `post_content` longtext COLLATE utf8mb4_unicode_520_ci NOT NULL,
  `post_title` text COLLATE utf8mb4_unicode_520_ci NOT NULL,
  `post_status` varchar(20) COLLATE utf8mb4_unicode_520_ci NOT NULL DEFAULT 'publish',
  `post_name` varchar(200) COLLATE utf8mb4_unicode_520_ci NOT NULL DEFAULT '',
  `post_parent` bigint(20) unsigned NOT NULL DEFAULT '0',
  `guid` varchar(255) COLLATE utf8mb4_unicode_520_ci NOT NULL DEFAULT '',
  `menu_order` int(11) NOT NULL DEFAULT '0',
  `post_type` varchar(20) COLLATE utf8mb4_unicode_520_ci NOT NULL DEFAULT 'post',
  PRIMARY KEY (`ID`),
  KEY `type_status_date` (`post_type`,`post_status`,`post_date`,`ID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

/*!40000 ALTER TABLE `wp_posts` DISABLE KEYS */;
INSERT INTO `wp_posts` VALUES
(101,1,'2025-08-05 09:11:02','2025-08-05 13:11:02','Lakeland\'s 12U travel squad. Home field: Simpson Park.','Lakeland Eagles 12U','publish','lakeland-eagles-12u',0,'https://www.mygamefilmnow.com/?post_type=gfn_team&p=101',0,'gfn_team'),
(102,7,'2025-09-03 11:40:00','2025-09-03 15:40:00','Duplicate created by the coach when he could not find the first one.','Lakeland Eagles - 12U','publish','lakeland-eagles-12u-2',0,'https://www.mygamefilmnow.com/?post_type=gfn_team&p=102',0,'gfn_team'),
(103,1,'2024-09-14 08:00:00','2024-09-14 12:00:00','2024 roster page. Kept for SEO.','LAKELAND EAGLES 12u','publish','lakeland-eagles-12u-roster',0,'https://www.mygamefilmnow.com/?p=103',0,'post'),
(104,2,'2026-01-09 11:22:00','2026-01-09 16:22:00','','Lakeland Eagles (12U)','publish','lakeland-eagles-12u-3',0,'https://www.mygamefilmnow.com/?post_type=gfn_team&p=104',0,'gfn_team'),
(105,1,'2025-08-11 10:00:00','2025-08-11 14:00:00','Lakeland High School varsity football. State champions 2018.','Lakeland Dreadnaughts','publish','lakeland-dreadnaughts',0,'https://www.mygamefilmnow.com/?post_type=gfn_team&p=105',0,'gfn_team'),
(106,1,'2025-08-11 10:30:00','2025-08-11 14:30:00','Little League affiliate. No relation to the high school program.','Lakeland Little League Dreadnaughts 10U','publish','lakeland-ll-dreadnaughts-10u',0,'https://www.mygamefilmnow.com/?post_type=gfn_team&p=106',0,'gfn_team'),
(107,1,'2025-08-12 09:00:00','2025-08-12 13:00:00','','Winter Haven Storm 10U','publish','winter-haven-storm-10u',0,'https://www.mygamefilmnow.com/?post_type=gfn_team&p=107',0,'gfn_team'),
(108,1,'2025-08-12 09:05:00','2025-08-12 13:05:00','','Winter Haven Storm 12U','publish','winter-haven-storm-12u',0,'https://www.mygamefilmnow.com/?post_type=gfn_team&p=108',0,'gfn_team'),
(109,1,'2025-08-13 09:00:00','2025-08-13 13:00:00','Middle school program. SEASON ONLY.','Bartow Yellow Jackets 8th Grade','publish','bartow-yellow-jackets-8th-grade',0,'https://www.mygamefilmnow.com/?post_type=gfn_team&p=109',0,'gfn_team'),
(110,1,'2025-08-14 09:00:00','2025-08-14 13:00:00','TOURNAMENT ONLY.','Auburndale Bloodhounds Majors','publish','auburndale-bloodhounds-majors',0,'https://www.mygamefilmnow.com/?post_type=gfn_team&p=110',0,'gfn_team'),
(111,1,'2025-08-15 09:00:00','2025-08-15 13:00:00','Plays a league season AND the Lakeland Fall Classic.','Chain O’ Lakes Chargers Coach Pitch','publish','chain-o-lakes-chargers',0,'https://www.mygamefilmnow.com/?post_type=gfn_team&p=111',0,'gfn_team'),
(112,1,'2025-08-16 09:00:00','2025-08-16 13:00:00','','Plant City Raiders JV','publish','plant-city-raiders-jv',0,'https://www.mygamefilmnow.com/?post_type=gfn_team&p=112',0,'gfn_team'),
(113,1,'2025-08-17 09:00:00','2025-08-17 13:00:00','','Haines City Hornets Senior League','publish','haines-city-hornets',0,'https://www.mygamefilmnow.com/?post_type=gfn_team&p=113',0,'gfn_team'),
(114,1,'2025-08-17 10:00:00','2025-08-17 14:00:00','','Mulberry Panthers','publish','mulberry-panthers',0,'https://www.mygamefilmnow.com/?post_type=gfn_team&p=114',0,'gfn_team'),
(301,1,'2026-02-02 10:00:00','2026-02-02 15:00:00','Three days at Chain O’ Lakes Park, Winter Haven. Jun 27–29, 2026.','Winter Haven Classic 2026','publish','winter-haven-classic-2026',0,'https://www.mygamefilmnow.com/?post_type=gfn_tournament&p=301',0,'gfn_tournament'),
(201,1,'2025-07-17 18:00:00','2025-07-17 22:00:00','Final: Eagles 7, Storm 4.','Lakeland Eagles 12U vs Winter Haven Storm 12U — 7/17/25','publish','eagles-vs-storm-7-17-25',0,'https://www.mygamefilmnow.com/?p=201',0,'post'),
(202,1,'2025-07-24 00:00:00','2025-07-24 04:00:00','Rematch. Nobody wrote down the start time.','Eagles vs Storm 7-24-25','publish','eagles-vs-storm-7-24-25',0,'https://www.mygamefilmnow.com/?p=202',0,'post'),
(203,2,'2025-09-05 19:30:00','2025-09-05 23:30:00','Kathleen is not on GameFilmNow.','Lakeland Dreadnaughts vs Kathleen Red Devils 9/5/25','publish','dreadnaughts-vs-kathleen',0,'https://www.mygamefilmnow.com/?p=203',0,'post'),
(204,1,'2025-10-04 10:00:00','2025-10-04 14:00:00','Lakeland Fall Classic, round 2.','Chain O’ Lakes Chargers Coach Pitch vs Mulberry Panthers Minors 10/4/25','publish','chargers-vs-panthers',0,'https://www.mygamefilmnow.com/?p=204',0,'post'),
(210,1,'2026-04-11 18:00:00','2026-04-11 21:00:00','Season opener.','Lakeland Eagles 12U vs Auburndale Bloodhounds','publish','eagles-vs-bloodhounds-4-11-26',0,'https://www.mygamefilmnow.com/?post_type=gfn_game&p=210',0,'gfn_game'),
(211,7,'2026-04-18 00:00:00','2026-04-18 04:00:00','Opponent to be confirmed.','Winter Haven Storm 10U vs TBD','publish','storm-10u-vs-tbd',0,'https://www.mygamefilmnow.com/?post_type=gfn_game&p=211',0,'gfn_game'),
(212,1,'2026-04-25 18:30:00','2026-04-25 22:30:00','','Bartow Yellow Jackets 8th Grade vs Lake Region Thunder','publish','jackets-vs-thunder',0,'https://www.mygamefilmnow.com/?post_type=gfn_game&p=212',0,'gfn_game'),
(213,2,'2026-05-01 19:00:00','2026-05-01 23:00:00','Unlisted link for the coaching staff only: https://www.youtube.com/watch?v=UNLISTEDvid1 — do not share.','Plant City Raiders JV @ Lakeland Dreadnaughts','publish','raiders-at-dreadnaughts',0,'https://www.mygamefilmnow.com/?post_type=gfn_game&p=213',0,'gfn_game'),
(214,1,'2026-06-27 09:00:00','2026-06-27 13:00:00','','Lakeland Eagles 12U vs Winter Haven Storm 12U — Winter Haven Classic Round 1','publish','whc-2026-r1-eagles-storm',0,'https://www.mygamefilmnow.com/?post_type=gfn_game&p=214',0,'gfn_game'),
(215,1,'2026-06-27 13:00:00','2026-06-27 17:00:00','','Chain O’ Lakes Chargers vs Auburndale Bloodhounds — Winter Haven Classic Round 2','publish','whc-2026-r2-chargers-bloodhounds',0,'https://www.mygamefilmnow.com/?post_type=gfn_game&p=215',0,'gfn_game'),
(216,1,'2025-10-05 14:00:00','2025-10-05 18:00:00','Fall Classic final.','Lakeland Eagles 12U vs Chain O’ Lakes Chargers — Lakeland Fall Classic','publish','fall-classic-eagles-chargers',0,'https://www.mygamefilmnow.com/?p=216',0,'post'),
(217,1,'2026-05-09 18:00:00','2026-05-09 22:00:00','Neither team has a league recorded anywhere.','Haines City Hornets Senior League vs Mulberry Panthers','publish','hornets-vs-panthers',0,'https://www.mygamefilmnow.com/?post_type=gfn_game&p=217',0,'gfn_game'),
(218,1,'2026-05-16 18:00:00','2026-05-16 22:00:00','Called in the 2nd. Refunds issued.','Eagles vs Storm — CANCELLED (lightning)','draft','eagles-storm-cancelled',0,'https://www.mygamefilmnow.com/?post_type=gfn_game&p=218',0,'gfn_game'),
(401,1,'2025-07-10 09:00:00','2025-07-10 13:00:00','Watch it live.','Lakeland Eagles 12U vs Winter Haven Storm — LIVE STREAM 7/17/25','publish','eagles-storm-live-7-17-25',0,'https://www.mygamefilmnow.com/?post_type=product&p=401',0,'product'),
(402,1,'2025-07-20 09:00:00','2025-07-20 13:00:00','Own it forever.','Eagles vs Storm Recording 7-17-25','publish','eagles-storm-recording-7-17-25',0,'https://www.mygamefilmnow.com/?post_type=product&p=402',0,'product'),
(403,1,'2025-08-20 09:00:00','2025-08-20 13:00:00','Every Eagles 12U game this fall.','Eagles 12U Team Pass Fall 2025','publish','eagles-12u-team-pass-fall-2025',0,'https://www.mygamefilmnow.com/?post_type=product&p=403',0,'product'),
(404,1,'2026-03-01 09:00:00','2026-03-01 14:00:00','All Eagles games in the Classic.','Winter Haven Classic Tournament Pass — Eagles','publish','whc-tournament-pass-eagles',0,'https://www.mygamefilmnow.com/?post_type=product&p=404',0,'product'),
(405,1,'2025-01-05 09:00:00','2025-01-05 14:00:00','Unlocks the film room.','Player Pass','publish','player-pass',0,'https://www.mygamefilmnow.com/?post_type=product&p=405',0,'product'),
(406,1,'2025-01-05 09:05:00','2025-01-05 14:05:00','Download and build your reel.','Highlight Mode 🎬 Add-On','publish','highlight-mode-add-on',0,'https://www.mygamefilmnow.com/?post_type=product&p=406',0,'product'),
(407,1,'2026-04-20 09:00:00','2026-04-20 13:00:00','Pick your ticket type.','Game Ticket — Dreadnaughts vs Bloodhounds','publish','game-ticket-dreadnaughts-bloodhounds',0,'https://www.mygamefilmnow.com/?post_type=product&p=407',0,'product'),
(4071,1,'2026-04-20 09:01:00','2026-04-20 13:01:00','','Game Ticket — Dreadnaughts vs Bloodhounds - Live Stream','publish','game-ticket-dreadnaughts-bloodhounds-live-stream',407,'https://www.mygamefilmnow.com/?post_type=product_variation&p=4071',0,'product_variation'),
(4072,1,'2026-04-20 09:02:00','2026-04-20 13:02:00','','Game Ticket — Dreadnaughts vs Bloodhounds - Recording','publish','game-ticket-dreadnaughts-bloodhounds-recording',407,'https://www.mygamefilmnow.com/?post_type=product_variation&p=4072',0,'product_variation'),
(4073,1,'2026-04-20 09:03:00','2026-04-20 13:03:00','','Game Ticket — Dreadnaughts vs Bloodhounds - Stream + Recording','publish','game-ticket-dreadnaughts-bloodhounds-bundle',407,'https://www.mygamefilmnow.com/?post_type=product_variation&p=4073',0,'product_variation'),
(410,1,'2025-07-20 10:00:00','2025-07-20 14:00:00','Both, cheaper.','Stream + Recording Bundle 7/17/25','publish','stream-recording-bundle-7-17-25',0,'https://www.mygamefilmnow.com/?post_type=product&p=410',0,'product'),
(411,1,'2025-05-01 09:00:00','2025-05-01 13:00:00','','GFN Trucker Hat','publish','gfn-trucker-hat',0,'https://www.mygamefilmnow.com/?post_type=product&p=411',0,'product'),
(412,1,'2025-06-01 09:00:00','2025-06-01 13:00:00','Logo on every stream all season.','Season Sponsor — Gold','publish','season-sponsor-gold',0,'https://www.mygamefilmnow.com/?post_type=product&p=412',0,'product'),
(414,1,'2025-10-06 09:00:00','2025-10-06 13:00:00','','Chain O’ Lakes Chargers — Recording 10/4/25','publish','chargers-recording-10-4-25',0,'https://www.mygamefilmnow.com/?post_type=product&p=414',0,'product');
/*!40000 ALTER TABLE `wp_posts` ENABLE KEYS */;
-- NOTE: product 413 ("Storm 10U Live Stream 8/2/25") was DELETED from wp_posts but is
-- still referenced by order 5010's line item. That orphan must survive the migration.

--
-- Table structure for table `wp_postmeta`
--

DROP TABLE IF EXISTS `wp_postmeta`;
CREATE TABLE `wp_postmeta` (
  `meta_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `post_id` bigint(20) unsigned NOT NULL DEFAULT '0',
  `meta_key` varchar(255) COLLATE utf8mb4_unicode_520_ci DEFAULT NULL,
  `meta_value` longtext COLLATE utf8mb4_unicode_520_ci,
  PRIMARY KEY (`meta_id`),
  KEY `post_id` (`post_id`),
  KEY `meta_key` (`meta_key`(191))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

/*!40000 ALTER TABLE `wp_postmeta` DISABLE KEYS */;
INSERT INTO `wp_postmeta` VALUES
(1001,101,'team_city','Lakeland'),(1002,101,'_team_city','field_5f3a1b2c3d4e5'),
(1003,101,'team_state','FL'),(1004,101,'_team_state','field_5f3a1b2c3d4e6'),
(1005,101,'team_division','12U'),(1006,101,'_team_division','field_5f3a1b2c3d4e7'),
(1007,101,'team_color_1','#1e8a3c'),(1008,101,'team_color_2','#0b3d1a'),
(1009,101,'home_venue','Simpson Park, Lakeland FL'),(1010,101,'coach_email','brian@lakelandeagles.org'),
(1020,102,'jet_team_city','Lakeland'),(1021,102,'jet_team_state','FL'),
(1022,102,'jet_division','12-U'),(1023,102,'jet_league','Mid-Florida Youth League'),
(1024,102,'_jet_engine_meta','a:2:{s:9:\"post_type\";s:8:\"gfn_team\";s:6:\"fields\";a:1:{s:8:\"division\";s:4:\"12-U\";}}'),
(1030,103,'division','12 and Under'),(1031,103,'league_name','Mid-Florida Youth League'),
(1040,104,'city','Lakeland'),(1041,104,'age_group','12u'),
(1050,105,'team_city','Lakeland'),(1051,105,'team_state','FL'),(1052,105,'team_division','Varsity'),
(1053,105,'program_type','High School'),(1054,105,'sport','football'),
(1060,106,'team_city','Lakeland'),(1061,106,'team_division','10-U'),
(1062,106,'program_type','Little League'),(1063,106,'sport','baseball'),
(1070,107,'team_city','Winter Haven'),(1071,107,'team_division','10U'),
(1072,107,'team_color_1','#7c3aed'),(1073,107,'coach_email','jen@winterhavenstorm.com'),
(1080,108,'team_city','Winter Haven'),(1081,108,'team_division','12U'),(1082,108,'team_color_1','#7c3aed'),
(1090,109,'team_city','Bartow'),(1091,109,'team_division','8th Grade'),(1092,109,'program_type','Middle School'),
(1100,110,'team_city','Auburndale'),(1101,110,'team_division','Majors'),
(1110,111,'team_city','Winter Haven'),(1111,111,'team_division','Coach Pitch'),
(1120,112,'team_city','Plant City'),(1121,112,'team_division','JV'),
(1122,112,'coach_name','AndrÃ© Beauchamp'),(1123,112,'program_type','High School'),
(1130,113,'team_city','Haines City'),(1131,113,'team_division','Senior League'),
(1140,114,'team_city','Mulberry'),
(1300,301,'tournament_dates','Jun 27–29, 2026'),
(1301,301,'tournament_venue','Chain O’ Lakes Park, Winter Haven FL'),
(1302,301,'bracket_photo','https://www.mygamefilmnow.com/wp-content/uploads/2026/06/whc-bracket.jpg'),
(1303,301,'rounds','Round 1 · Sat Jun 27|Round 2 · Sat Jun 27|Semifinal · Sun Jun 28|Final · Mon Jun 29'),
(1304,301,'tournament_pass_price','39.00'),
(2010,201,'league_name','Mid-Florida Youth League'),
(2011,201,'home_team','Lakeland Eagles 12U'),(2012,201,'away_team','Winter Haven Storm 12U'),
(2013,201,'home_score','7'),(2014,201,'away_score','4'),
(2015,201,'game_youtube','https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=45s'),(2016,201,'venue','Simpson Park'),
(2020,202,'home_team','Lakeland Eagles - 12U'),(2021,202,'away_team','Winter Haven Storm 12U'),
(2022,202,'_youtube_url','https://youtu.be/kJQP7kiw5Fk?list=PLabc123&index=2'),
(2030,203,'home_team','Lakeland Dreadnaughts'),(2031,203,'away_team','Kathleen Red Devils'),
(2032,203,'yt_link','https://www.youtube.com/embed/9bZkp7q19f0'),
(2040,204,'home_team','Chain O’ Lakes Chargers Coach Pitch'),(2041,204,'away_team','Mulberry Panthers Minors'),
(2042,204,'video_url','https://vimeo.com/76979871'),(2043,204,'round_label','Round 2 · Sat Oct 4'),
(2100,210,'game_date','2026-04-11 18:00:00'),(2101,210,'_game_date','field_6a1b2c3d4e5f0'),
(2102,210,'home_team','101'),(2103,210,'_home_team','field_6a1b2c3d4e5f1'),
(2104,210,'away_team','110'),(2105,210,'_away_team','field_6a1b2c3d4e5f2'),
(2106,210,'stream_start','2026-04-11 17:30:00'),(2107,210,'stream_end','2026-04-11 20:30:00'),
(2108,210,'stream_price','9.99'),(2109,210,'recording_price','14.99'),
(2110,211,'home_team','107'),(2111,211,'away_team_text','TBD'),
(2120,212,'home_team','109'),(2121,212,'away_team_text','Lake Region Thunder'),
(2122,212,'game_youtube','https://www.youtube.com/live/abcDEF12345'),
(2130,213,'jet_game_datetime','2026-05-01 19:00'),(2131,213,'jet_home_team_id','105'),
(2132,213,'jet_away_team_id','112'),(2133,213,'video_url','http://old.gamefilmnow.com/video/deadlink.mp4'),
(2140,214,'tournament_id','301'),(2141,214,'round_label','Round 1 · Sat Jun 27'),
(2142,214,'home_team','101'),(2143,214,'away_team','108'),(2144,214,'venue','Chain O’ Lakes Park — Field 3'),
(2150,215,'tournament_id','301'),(2151,215,'round_label','Round 2 · Sat Jun 27'),
(2152,215,'home_team','111'),(2153,215,'away_team','110'),
(2160,216,'home_team','Lakeland Eagles (12U)'),(2161,216,'away_team','Chain O’ Lakes Chargers Coach Pitch'),
(2162,216,'round_label','Final · Sun Oct 5'),
(2163,216,'game_youtube','https://youtube.com/watch?v=M7lc1UVf-VE&list=PLfallclassic&t=1h2m3s'),
(2170,217,'home_team','113'),(2171,217,'away_team','114'),
(2180,218,'home_team','101'),(2181,218,'away_team','108'),(2182,218,'game_status','cancelled'),
(4010,401,'_price','9.99'),(4011,401,'_regular_price','9.99'),(4012,401,'_sku','LS-20250717-EAG'),
(4013,401,'_virtual','yes'),(4014,401,'_stock_status','instock'),(4015,401,'_gfn_game_id','201'),
(4020,402,'_price','14.99'),(4021,402,'_regular_price','14.99'),(4022,402,'_sku','REC-20250717-EAG'),(4023,402,'_virtual','yes'),
(4030,403,'_price','79.00'),(4031,403,'_regular_price','79.00'),(4032,403,'_sku','TP-EAG12U-F25'),(4033,403,'_virtual','yes'),
(4040,404,'_price','39.00'),(4041,404,'_regular_price','39.00'),(4042,404,'_sku','TRP-WHC26-EAG'),(4043,404,'_virtual','yes'),
(4050,405,'_price','75.00'),(4051,405,'_regular_price','75.00'),(4052,405,'_sku','PLAYERPASS'),(4053,405,'_virtual','yes'),
(4060,406,'_price','40.00'),(4061,406,'_regular_price','40.00'),(4062,406,'_sku','HIGHLIGHT40'),(4063,406,'_virtual','yes'),
(4070,407,'_product_attributes','a:1:{s:11:\"ticket-type\";a:3:{s:4:\"name\";s:11:\"Ticket Type\";s:5:\"value\";s:36:\"Live Stream | Recording | Stream + Recording\";s:12:\"is_variation\";i:1;}}'),
(4074,4071,'_price','9.99'),(4075,4071,'_regular_price','9.99'),(4076,4071,'attribute_ticket-type','Live Stream'),
(4077,4072,'_price','14.99'),(4078,4072,'_regular_price','14.99'),(4079,4072,'attribute_ticket-type','Recording'),
(4080,4073,'_price','19.99'),(4081,4073,'_regular_price','19.99'),(4082,4073,'attribute_ticket-type','Stream + Recording'),
(4100,410,'_price','19.99'),(4101,410,'_children','a:2:{i:0;i:401;i:1;i:402;}'),(4102,410,'_sku','BUNDLE-20250717'),
(4110,411,'_price','24.00'),(4111,411,'_regular_price','24.00'),(4112,411,'_sku','HAT-TRUCKER'),(4113,411,'_virtual','no'),
(4120,412,'_price','1,299.00'),(4121,412,'_regular_price','1,299.00'),(4122,412,'_sku','SPONSOR-GOLD'),
(4140,414,'_price','14.99'),(4141,414,'_regular_price','14.99'),(4142,414,'_sku','REC-20251004-CHG');
/*!40000 ALTER TABLE `wp_postmeta` ENABLE KEYS */;

--
-- WooCommerce order tables (legacy post-based order storage)
--

DROP TABLE IF EXISTS `wp_woocommerce_order_items`;
CREATE TABLE `wp_woocommerce_order_items` (
  `order_item_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `order_item_name` text COLLATE utf8mb4_unicode_520_ci NOT NULL,
  `order_item_type` varchar(200) COLLATE utf8mb4_unicode_520_ci NOT NULL DEFAULT '',
  `order_id` bigint(20) unsigned NOT NULL,
  PRIMARY KEY (`order_item_id`),
  KEY `order_id` (`order_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

/*!40000 ALTER TABLE `wp_woocommerce_order_items` DISABLE KEYS */;
INSERT INTO `wp_woocommerce_order_items` VALUES
(9001,'Lakeland Eagles 12U vs Winter Haven Storm — LIVE STREAM 7/17/25','line_item',5001),
(9002,'Eagles vs Storm Recording 7-17-25','line_item',5002),
(9003,'Eagles 12U Team Pass Fall 2025','line_item',5003),
(9004,'Game Ticket — Dreadnaughts vs Bloodhounds - Stream + Recording','line_item',5004),
(9005,'Player Pass','line_item',5005),
(9006,'GFN Trucker Hat','line_item',5006),
(9007,'Winter Haven Classic Tournament Pass — Eagles','line_item',5007),
(9008,'Player Pass','line_item',5008),
(9009,'Highlight Mode 🎬 Add-On','line_item',5009),
(9010,'Storm 10U Live Stream 8/2/25','line_item',5010),
(9011,'Eagles 12U Team Pass Fall 2025','line_item',5011),
(9012,'Chain O’ Lakes Chargers — Recording 10/4/25','line_item',5012),
(9013,'Shipping','shipping',5006);
/*!40000 ALTER TABLE `wp_woocommerce_order_items` ENABLE KEYS */;

DROP TABLE IF EXISTS `wp_woocommerce_order_itemmeta`;
CREATE TABLE `wp_woocommerce_order_itemmeta` (
  `meta_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `order_item_id` bigint(20) unsigned NOT NULL,
  `meta_key` varchar(255) COLLATE utf8mb4_unicode_520_ci DEFAULT NULL,
  `meta_value` longtext COLLATE utf8mb4_unicode_520_ci,
  PRIMARY KEY (`meta_id`),
  KEY `order_item_id` (`order_item_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

/*!40000 ALTER TABLE `wp_woocommerce_order_itemmeta` DISABLE KEYS */;
INSERT INTO `wp_woocommerce_order_itemmeta` VALUES
(8001,9001,'_product_id','401'),(8002,9001,'_variation_id','0'),(8003,9001,'_qty','1'),
(8004,9001,'_line_subtotal','9.99'),(8005,9001,'_line_total','9.99'),
(8006,9002,'_product_id','402'),(8007,9002,'_qty','1'),(8008,9002,'_line_total','14.99'),
(8009,9003,'_product_id','403'),(8010,9003,'_qty','1'),(8011,9003,'_line_total','79.00'),
(8012,9004,'_product_id','407'),(8013,9004,'_variation_id','4073'),(8014,9004,'_qty','1'),(8015,9004,'_line_total','19.99'),
(8016,9005,'_product_id','405'),(8017,9005,'_qty','1'),(8018,9005,'_line_total','75.00'),
(8019,9006,'_product_id','411'),(8020,9006,'_qty','2'),(8021,9006,'_line_total','48.00'),
(8022,9007,'_product_id','404'),(8023,9007,'_qty','1'),(8024,9007,'_line_total','39.00'),
(8025,9008,'_product_id','405'),(8026,9008,'_qty','1'),(8027,9008,'_line_total','75.00'),
(8028,9009,'_product_id','406'),(8029,9009,'_qty','1'),(8030,9009,'_line_total','40.00'),
-- MESS: product 413 no longer exists in wp_posts. This is the orphan line item.
(8031,9010,'_product_id','413'),(8032,9010,'_qty','1'),(8033,9010,'_line_total','9.99'),
(8034,9011,'_product_id','403'),(8035,9011,'_qty','1'),(8036,9011,'_line_total','0.00'),
(8037,9012,'_product_id','414'),(8038,9012,'_qty','1'),(8039,9012,'_line_total','14.99'),
(8040,9013,'method_title','Flat rate'),(8041,9013,'cost','5.00');
/*!40000 ALTER TABLE `wp_woocommerce_order_itemmeta` ENABLE KEYS */;

--
-- Orders live in wp_posts as post_type='shop_order' on this (pre-HPOS) site.
--

INSERT INTO `wp_posts` (`ID`,`post_author`,`post_date`,`post_date_gmt`,`post_content`,`post_title`,`post_status`,`post_name`,`post_parent`,`guid`,`menu_order`,`post_type`) VALUES
(5001,3,'2025-07-15 20:12:00','2025-07-16 00:12:00','','Order &ndash; July 15, 2025 @ 08:12 PM','wc-completed','order-5001',0,'https://www.mygamefilmnow.com/?post_type=shop_order&p=5001',0,'shop_order'),
(5002,0,'2025-07-21 09:30:00','2025-07-21 13:30:00','','Order &ndash; July 21, 2025 @ 09:30 AM','wc-processing','order-5002',0,'https://www.mygamefilmnow.com/?post_type=shop_order&p=5002',0,'shop_order'),
(5003,4,'2025-08-25 14:02:00','2025-08-25 18:02:00','','Order &ndash; August 25, 2025 @ 02:02 PM','wc-refunded','order-5003',0,'https://www.mygamefilmnow.com/?post_type=shop_order&p=5003',0,'shop_order'),
(5004,5,'2026-04-21 10:00:00','2026-04-21 14:00:00','','Order &ndash; April 21, 2026 @ 10:00 AM','wc-completed','order-5004',0,'https://www.mygamefilmnow.com/?post_type=shop_order&p=5004',0,'shop_order'),
(5005,6,'2026-01-11 11:11:00','2026-01-11 16:11:00','','Order &ndash; January 11, 2026 @ 11:11 AM','wc-failed','order-5005',0,'https://www.mygamefilmnow.com/?post_type=shop_order&p=5005',0,'shop_order'),
(5006,0,'2025-05-09 18:00:00','2025-05-09 22:00:00','','Order &ndash; May 9, 2025 @ 06:00 PM','wc-cancelled','order-5006',0,'https://www.mygamefilmnow.com/?post_type=shop_order&p=5006',0,'shop_order'),
(5007,7,'2026-03-05 08:45:00','2026-03-05 13:45:00','','Order &ndash; March 5, 2026 @ 08:45 AM','wc-on-hold','order-5007',0,'https://www.mygamefilmnow.com/?post_type=shop_order&p=5007',0,'shop_order'),
(5008,8,'2025-09-12 19:00:00','2025-09-12 23:00:00','','Order &ndash; September 12, 2025 @ 07:00 PM','wc-completed','order-5008',0,'https://www.mygamefilmnow.com/?post_type=shop_order&p=5008',0,'shop_order'),
(5009,9,'2025-09-13 07:20:00','2025-09-13 11:20:00','','Order &ndash; September 13, 2025 @ 07:20 AM','wc-completed','order-5009',0,'https://www.mygamefilmnow.com/?post_type=shop_order&p=5009',0,'shop_order'),
(5010,3,'2025-08-02 12:00:00','2025-08-02 16:00:00','','Order &ndash; August 2, 2025 @ 12:00 PM','wc-completed','order-5010',0,'https://www.mygamefilmnow.com/?post_type=shop_order&p=5010',0,'shop_order'),
(5011,10,'2025-08-26 09:00:00','2025-08-26 13:00:00','','Order &ndash; August 26, 2025 @ 09:00 AM','wc-completed','order-5011',0,'https://www.mygamefilmnow.com/?post_type=shop_order&p=5011',0,'shop_order'),
(5012,0,'2025-10-07 16:40:00','2025-10-07 20:40:00','','Order &ndash; October 7, 2025 @ 04:40 PM','wc-completed','order-5012',0,'https://www.mygamefilmnow.com/?post_type=shop_order&p=5012',0,'shop_order');

INSERT INTO `wp_postmeta` (`meta_id`,`post_id`,`meta_key`,`meta_value`) VALUES
(7001,5001,'_customer_user','3'),(7002,5001,'_order_total','9.99'),(7003,5001,'_order_currency','USD'),
(7004,5001,'_billing_email','dana.riddle@gmail.com'),(7005,5001,'_billing_first_name','Dana'),(7006,5001,'_billing_last_name','Riddle'),
(7007,5001,'_payment_method_title','Credit Card (Stripe)'),(7008,5001,'_order_key','wc_order_aB1cD2eF'),
-- MESS: guest checkout. _customer_user is 0; only the billing email identifies the human.
(7010,5002,'_customer_user','0'),(7011,5002,'_order_total','14.99'),(7012,5002,'_order_currency','USD'),
(7013,5002,'_billing_email','granny.pearl@aol.com'),(7014,5002,'_billing_first_name','Pearl'),(7015,5002,'_billing_last_name','Hutchins'),
-- MESS: fully refunded. Entitlement must NOT survive.
(7020,5003,'_customer_user','4'),(7021,5003,'_order_total','79.00'),(7022,5003,'_refund_amount','79.00'),
(7023,5003,'_order_currency','USD'),(7024,5003,'_billing_email','t.carter@yahoo.com'),
-- MESS: partially refunded. Entitlement SURVIVES (config.entitlements.keepOnPartialRefund).
(7030,5004,'_customer_user','5'),(7031,5004,'_order_total','19.99'),(7032,5004,'_refund_amount','5.00'),
(7033,5004,'_order_currency','USD'),(7034,5004,'_billing_email','john.smith@outlook.com'),
(7040,5005,'_customer_user','6'),(7041,5005,'_order_total','75.00'),(7042,5005,'_order_currency','USD'),
(7043,5005,'_billing_email','luis.munoz@example.com'),
(7050,5006,'_customer_user','0'),(7051,5006,'_order_total','53.00'),(7052,5006,'_order_currency','USD'),
(7053,5006,'_billing_email','walkin@example.com'),
(7060,5007,'_customer_user','7'),(7061,5007,'_order_total','39.00'),(7062,5007,'_order_currency','USD'),
(7063,5007,'_billing_email','brian@lakelandeagles.org'),
-- MESS: 5008 and 5009 are the SAME HUMAN under plus-addressing. Review decides whether to merge.
(7070,5008,'_customer_user','8'),(7071,5008,'_order_total','75.00'),(7072,5008,'_order_currency','USD'),
(7073,5008,'_billing_email','mike+eagles@gmail.com'),
(7080,5009,'_customer_user','9'),(7081,5009,'_order_total','40.00'),(7082,5009,'_order_currency','USD'),
(7083,5009,'_billing_email','mike@gmail.com'),
(7090,5010,'_customer_user','3'),(7091,5010,'_order_total','9.99'),(7092,5010,'_order_currency','USD'),
(7093,5010,'_billing_email','dana.riddle@gmail.com'),
-- MESS: comp order. $0 total, paid by nobody, still grants access.
(7100,5011,'_customer_user','10'),(7101,5011,'_order_total','0.00'),(7102,5011,'_order_currency','USD'),
(7103,5011,'_payment_method_title','Manual / Comp'),(7104,5011,'_billing_email','jen@winterhavenstorm.com'),
-- MESS: guest order whose billing email matches an existing account (user 5).
(7110,5012,'_customer_user','0'),(7111,5012,'_order_total','14.99'),(7112,5012,'_order_currency','USD'),
(7113,5012,'_billing_email','john.smith@outlook.com'),(7114,5012,'_billing_first_name','John'),(7115,5012,'_billing_last_name','Smith');

/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;

-- Dump completed on 2026-07-20 14:03:55
