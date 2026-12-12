// A rating slide: sentence + slider, then (practice only) feedback, then a
// yes/no comprehension question if the trial has one. Used for both the
// practice block and the main block.
function rating_slide(name, slider_id, stims, is_practice) {
  var s = "#" + name;

  return slide({
    name : name,

    /* trial information for this block
       (the variable 'stim' will change between each of these values,
       and for each of these, present_handle will be run.) */
    present : stims,

    present_handle : function(stim) {
      this.stim = stim;
      this.trial_start = Date.now();
      this.rating = null;
      this.rating_rt = null;
      this.q_response = null;
      this.q_rt = null;

      if (is_practice) { exp.practice_counter += 1; } else { exp.trial_counter += 1; }

      $(s + " .err").hide();
      $(s + " .feedback_part").hide();
      $(s + " .comp_part").hide();
      $(s + " .sentence").html(stim.sentence).show();
      $(s + " .rating_part").show();

      var $slider = $("#" + slider_id);
      utils.make_slider("#" + slider_id, function(event, ui) {
        exp.sliderPost = ui.value;
        $slider.addClass("touched"); // reveals the fill once the participant responds
      });
      // fill the bar from the left end up to the handle
      $slider.slider("option", "range", "min");

      // Rebuilding the slider fires its change event, so reset AFTER building it.
      exp.sliderPost = null; // erase current slider value
      $slider.removeClass("touched");
    },

    // "Continue" under the slider
    button : function() {
      if (exp.sliderPost == null) {
        $(s + " .err").show();
        return;
      }
      this.rating = exp.sliderPost;
      this.rating_rt = Date.now() - this.trial_start;
      $(s + " .rating_part").hide();

      if (is_practice && this.stim.feedback) {
        $(s + " .feedback").html(this.stim.feedback);
        $(s + " .feedback_part").show();
      } else {
        this.next_step();
      }
    },

    // "Continue" under the practice feedback
    after_feedback : function() {
      $(s + " .feedback_part").hide();
      this.next_step();
    },

    next_step : function() {
      if (this.stim.question) {
        $(s + " .sentence").hide(); // the question is answered from memory
        $(s + " .comp_q").html(this.stim.question);
        $(s + " .comp_feedback").hide();
        $(s + " .comp_buttons").show();
        $(s + " .comp_part").show();
        this.q_start = Date.now();
      } else {
        this.finish();
      }
    },

    // Yes / No buttons
    answer : function(resp) {
      this.q_response = resp;
      this.q_rt = Date.now() - this.q_start;

      if (is_practice) {
        var correct_word = this.stim.answer == "Y" ? "Yes" : "No";
        $(s + " .comp_buttons").hide();
        $(s + " .comp_feedback_text").html(
          resp == this.stim.answer ? "Correct!" : "Not quite. The answer is \"" + correct_word + "\"."
        );
        $(s + " .comp_feedback").show();
      } else {
        this.finish();
      }
    },

    finish : function() {
      this.log_responses();
      /* use _stream.apply(this); if and only if there is
         "present" data. (and only *after* responses are logged) */
      _stream.apply(this);
    },

    log_responses : function() {
      var has_q = !!this.stim.question;
      exp.data_trials.push(_.extend({}, this.stim, {
        "trial_type" : is_practice ? "practice" : "main",
        "trial_number" : is_practice ? exp.practice_counter : exp.trial_counter,
        "slide_number_in_experiment" : exp.phase,
        "response" : this.rating,          // 0 = completely unnatural, 1 = completely natural
        "rt" : this.rating_rt,
        "question_response" : has_q ? this.q_response : "",
        "question_correct" : has_q ? (this.q_response == this.stim.answer ? 1 : 0) : "",
        "question_rt" : has_q ? this.q_rt : ""
      }));
    }
  });
}

function make_slides(f) {
  var slides = {};

  slides.consent = slide({
    name : "consent",
    agree : function() {
      exp.consent_time = new Date().toISOString();
      exp.go(); // use exp.go() if and only if there is no "present" data.
    },
    decline : function() {
      $("#consent .consent_form").hide();
      $("#consent .consent_declined").show();
      $(".progress").hide();
    }
  });

  slides.i0 = slide({
    name : "i0",
    start : function() {
      exp.startT = Date.now();
      $(".n_trials").html(exp.n_trials);
    }
  });

  slides.practice = rating_slide("practice", "practice_slider", practice.slice(), true);

  slides.end_practice = slide({
    name : "end_practice",
    button : function() {
      exp.go(); // use exp.go() if and only if there is no "present" data.
    }
  });

  slides.one_slider = rating_slide("one_slider", "single_slider", exp.all_stims, false);

  slides.subj_info = slide({
    name : "subj_info",
    submit : function(e) {
      exp.subj_data = {
        language : $("#language").val(),
        american : $("#american").val(),
        assess : $('input[name="assess"]:checked').val(),
        age : $("#age").val(),
        gender : $("#gender").val(),
        comments : $("#comments").val(),
        singleHit : $('input[name="checkbox"]:checked').val()
      };
      exp.go(); // use exp.go() if and only if there is no "present" data.
    }
  });

  slides.thanks = slide({
    name : "thanks",
    start : function() {
      var q_trials = _.filter(exp.data_trials, function(t) {
        return t.trial_type == "main" && t.question;
      });
      var n_correct = _.filter(q_trials, function(t) { return t.question_correct === 1; }).length;

      exp.data = {
        "trials" : exp.data_trials,
        "catch_trials" : exp.catch_trials,
        "system" : exp.system,
        "list" : exp.list_label,
        "list_number" : exp.list_number,
        "condition" : exp.list_label,
        "consent_time" : exp.consent_time,
        "comprehension_accuracy" : q_trials.length ? n_correct / q_trials.length : null,
        "subject_information" : exp.subj_data,
        "time_in_minutes" : (Date.now() - exp.startT) / 60000
      };
      setTimeout(function() { turk.submit(exp.data); }, 1000);
    }
  });

  return slides;
}

/// list assignment ///

// Lists are numbered 1..45 and labelled "1a-1" ... "5c-3"
// (version, then adverbial slot). To force a list, open the page with
// ?list=N (e.g. ?list=17) or ?list=LABEL (e.g. ?list=2b-3).
// Otherwise a list is chosen uniformly at random.
function choose_list() {
  var labels = _.map(lists, function(l) { return l[0].list; });
  var match = window.location.search.match(/[?&]list=([^&]+)/);
  if (match) {
    var requested = decodeURIComponent(match[1]);
    var idx = _.indexOf(labels, requested);
    if (idx < 0 && /^\d+$/.test(requested)) {
      idx = parseInt(requested, 10) - 1;
    }
    if (idx >= 0 && idx < lists.length) {
      return idx;
    }
    console.warn("Unknown list '" + requested + "'; choosing at random.");
  }
  return _.random(0, lists.length - 1);
}

/// init ///

function init() {
  exp.trials = [];
  exp.catch_trials = [];
  exp.data_trials = [];
  exp.trial_counter = 0;
  exp.practice_counter = 0;

  var idx = choose_list();
  exp.list_number = idx + 1;
  exp.list_label = lists[idx][0].list;

  var critical = _.map(lists[idx], function(s) {
    return _.extend({ itemType : "critical" }, s);
  });
  var filler_items = _.map(fillers, function(s) {
    return _.extend({ itemType : "filler", list : exp.list_label }, s);
  });

  // Critical items and fillers are shuffled together.
  exp.all_stims = _.shuffle(critical.concat(filler_items));
  exp.n_trials = exp.all_stims.length;
  console.log("List " + exp.list_number + " (" + exp.list_label + "):", exp.all_stims);

  exp.system = {
    Browser : BrowserDetect.browser,
    OS : BrowserDetect.OS,
    screenH : screen.height,
    screenUH : exp.height,
    screenW : screen.width,
    screenUW : exp.width
  };

  // blocks of the experiment:
  exp.structure = ["consent", "i0", "practice", "end_practice", "one_slider", "subj_info", "thanks"];

  // make corresponding slides:
  exp.slides = make_slides(exp);

  exp.nQs = utils.get_exp_length(); // relies on structure and slides being defined

  $(".slide").hide(); // hide everything

  // make sure turkers have accepted HIT (or you're not in mturk),
  // and that they ticked the one-HIT-only checkbox
  $("#start_button").click(function() {
    if (turk.previewMode) {
      $("#mustaccept").show();
    } else if (!$("#checkbox").is(":checked")) {
      $("#checkbox_err").show();
    } else {
      $("#start_button").off("click");
      exp.go();
    }
  });

  exp.go(); // show first slide
}
