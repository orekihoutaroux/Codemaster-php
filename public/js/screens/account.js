// ===== ACCOUNT ACCESS AND GAME ENTRY =====
function apiCheckUsernameAvailability(username){
    return fetch('/api/players/'+encodeURIComponent(username))
    .then(function(res){
        return res.json().then(function(data){
            if(!res.ok)throw new Error((data&&data.message)||'Could not check the username. Please try again.');
            if(data&&data.status==='not_found')return true;
            if(data&&data.status==='ok')return false;
            throw new Error('Could not check the username. Please try again.');
        });
    });
}

function apiStartPlayer(username,password){
    return fetch('/api/players/'+encodeURIComponent(username)+'/start',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({
            password:password,
            role:playerRole,
            yearLevel:playerYearLevel,
            block:playerBlock,
            character:selectedChar?selectedChar.name:''
        })
    })
    .then(function(res){
        return res.json().then(function(data){
            if(!res.ok || !data || data.status!=='ok'){
                throw new Error((data&&data.message)||'Could not create player');
            }
            return data;
        });
    });
}

function apiLoginPlayer(username,password){
    return fetch('/api/auth/login',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({username:username,password:password})
    })
    .then(function(res){
        return res.json().then(function(data){
            if(!res.ok || !data || data.status!=='ok'){
                throw new Error((data&&data.message)||'Could not log in');
            }
            return data;
        });
    });
}

function launchDungeon(message){
    localStorage.setItem(ACTIVE_PLAYER_SESSION_KEY,playerUsername);
    document.body.setAttribute('data-active-player',playerUsername);
    returningPlayerName=playerUsername;
    if(hp<=0){
        hp=maxHp;
        streak=0;
        wrongStreak=0;
        saveState();
    }
    showScreen('game-screen');
    document.getElementById('player-name').textContent=playerUsername+' | '+playerRole;
    updatePlayerTitleUI();
    SPR.drawTo(document.getElementById('header-avatar'),'hero',selectedChar.id,{crop:'bust'});
    TIMER_MAX=30+(selectedChar.ability==='addTime'?(Number(selectedChar.timerBonus)||10):0); // Scholar: +10s
    var progEl=document.getElementById('lex-progress-fill');if(progEl)progEl.style.width='5%';
    document.getElementById('player-level').textContent='LVL '+level;
    var heroPlateName=document.getElementById('hero-plate-name');if(heroPlateName)heroPlateName.textContent=selectedChar.name;
    updatePlayerHP();
    startCharacterAnimation();encounterCount=0;spawnMonster();loadQuestion();
    if(message)showToast(message,'success');
}

function loginUser(){
    var nameField=document.getElementById('username-input');
    var passwordField=document.getElementById('password-input');
    var loginBtn=document.getElementById('add-user-login-btn');
    var status=document.getElementById('add-user-status');
    var username=(nameField?nameField.value:'').trim();
    var password=passwordField?passwordField.value:'';
    if(!username || password.length<6){
        if(status)status.textContent='Enter your username and password to log in.';
        return;
    }
    if(loginBtn){loginBtn.disabled=true;loginBtn.textContent='LOGGING IN...';}
    var loginError='';

    apiLoginPlayer(username,password)
    .then(function(data){
        var profile=(data.player&&data.player.profile)||{};
        playerUsername=data.player.username;
        playerRole=profile.role||'Student';
        playerYearLevel=profile.yearLevel||'';
        playerBlock=profile.block||'';
        selectedChar=CHARACTERS.find(function(char){return char.name===profile.character;})||null;

        var roleField=document.getElementById('role-select');
        var yearField=document.getElementById('year-level-select');
        var blockField=document.getElementById('block-select');
        if(roleField)roleField.value=playerRole;
        if(yearField)yearField.value=playerYearLevel;
        if(blockField)blockField.value=playerBlock;

        // Login only verifies the account. Every player continues through hero
        // selection before the dungeon, with their saved hero preselected.
        if(status)status.textContent='Account verified. Choose a hero to continue.';
        showScreen('select-screen');
        showToast('Login successful. Choose your hero.','success');
    })
    .catch(function(err){
        console.error('loginUser failed:',err);
        loginError=err.message||'Invalid username or password.';
        showToast('Login failed','error');
    })
    .finally(function(){
        if(loginBtn)loginBtn.textContent='LOG IN';
        updateAddUserState();
        // updateAddUserState() clears the status line, so show the reason last.
        if(loginError&&status)status.textContent=loginError;
    });
}

// LOG OUT on the home page asks first (overlays/logout-confirm.html); CANCEL,
// Esc or a click outside the box keeps the player logged in.
var logoutFocusReturn=null;
function logoutPlayer(){
    var name=playerUsername||returningPlayerName;
    var overlay=document.getElementById('logout-confirm-overlay');
    if(!name)return;
    if(!overlay){confirmLogoutPlayer();return;}
    var nameEl=document.getElementById('logout-confirm-name');if(nameEl)nameEl.textContent=name;
    logoutFocusReturn=document.activeElement;
    overlay.style.display='flex';
    setTimeout(function(){var cancel=document.getElementById('logout-cancel-btn');if(cancel)cancel.focus();},0);
}

function closeLogoutConfirm(){
    var overlay=document.getElementById('logout-confirm-overlay');
    if(overlay)overlay.style.display='none';
}

function cancelLogoutPlayer(){
    closeLogoutConfirm();
    if(logoutFocusReturn&&typeof logoutFocusReturn.focus==='function')logoutFocusReturn.focus();
    logoutFocusReturn=null;
}

// Confirmed: forget the player on this page. Their account and saved progress
// stay on the server; the next ENTER DUNGEON asks for the username and
// password again (enterDungeon() in js/core/audio.js).
function confirmLogoutPlayer(){
    closeLogoutConfirm();logoutFocusReturn=null;
    var name=playerUsername||returningPlayerName;
    if(!name)return;
    if(typeof resetRuntimeEncounter==='function')resetRuntimeEncounter();
    playerUsername='';returningPlayerName='';
    playerRole='Student';playerYearLevel='';playerBlock='';
    selectedChar=null;playerProgression=null;
    if(typeof setHeroReselectMode==='function')setHeroReselectMode(false);
    applyStateObject(getDefaultState()); // nothing is saved: nobody is logged in now
    localStorage.removeItem(ACTIVE_PLAYER_SESSION_KEY);
    document.body.removeAttribute('data-active-player');
    ['username-input','password-input'].forEach(function(id){var f=document.getElementById(id);if(f)f.value='';});
    if(typeof clearPasswordConfirm==='function')clearPasswordConfirm();
    var roleField=document.getElementById('role-select');if(roleField)roleField.value='Student';
    ['year-level-select','block-select'].forEach(function(id){var f=document.getElementById(id);if(f)f.value='';});
    syncUiFromState();
    if(typeof updateHomeWelcome==='function')updateHomeWelcome();
    showToast('Logged out of '+name+'.','info');
    var enter=document.getElementById('enter-dungeon-btn');if(enter)enter.focus();
}

// After RESTART GAME: the player is signed in and the run was already reset,
// so only the chosen hero's stats need applying before the battle starts.
function startNewRunWithHero(){
    if(!selectedChar||!playerUsername)return;
    playFloorStartSfx();
    var enterBtn=document.getElementById('confirm-btn');
    if(enterBtn){enterBtn.disabled=true;enterBtn.textContent='STARTING...';}
    applySelectedCharacterStats();
    hp=maxHp;
    saveState();
    setHeroReselectMode(false);
    apiSetCharacter(selectedChar.name)
    .then(function(){return typeof apiProgressionEvent==='function'?apiProgressionEvent('progress_sync',getProgressionMetrics(),false):null;})
    .catch(function(){})
    .then(function(){enterDungeonWithTutorial('New run started with '+selectedChar.name+'!');})
    .finally(function(){if(enterBtn){enterBtn.textContent='ENTER DUNGEON';updateEnterButtonState();}});
}

function startGame(){
    if(heroReselectMode){startNewRunWithHero();return;}
    var nameField=document.getElementById('username-input');
    var roleField=document.getElementById('role-select');
    var yearField=document.getElementById('year-level-select');
    var blockField=document.getElementById('block-select');
    var passwordField=document.getElementById('password-input');
    playerUsername=(nameField?nameField.value:'').trim().slice(0,24);
    playerRole=roleField?roleField.value:'Student';
    playerYearLevel=yearField?yearField.value.trim():'';
    playerBlock=blockField?blockField.value.trim():'';
    var password=passwordField?passwordField.value:'';
    if(!selectedChar||!playerUsername||password.length<6)return;
    playFloorStartSfx();
    var enterBtn=document.getElementById('confirm-btn');
    if(enterBtn){enterBtn.disabled=true;enterBtn.textContent='SAVING ACCOUNT...';}

    // The database record is created only after a hero has been selected. The
    // dungeon opens after MongoDB confirms the profile is ready.
    apiStartPlayer(playerUsername,password)
    .then(function(){return loadState(playerUsername);})
    .then(function(){applySelectedCharacterStats();saveState();})
    .then(function(){return loadPlayerProgression();})
    .then(function(){return apiProgressionEvent('progress_sync',getProgressionMetrics(),false);})
    .then(function(){
        if(passwordField)passwordField.value='';
        enterDungeonWithTutorial('Account saved to MongoDB');
    })
    .catch(function(err){
        console.error('startGame failed:',err);
        showToast(err.message||'Could not create account. Try again.','error');
    })
    .finally(function(){
        if(enterBtn){enterBtn.textContent='ENTER DUNGEON';updateEnterButtonState();}
    });
}

