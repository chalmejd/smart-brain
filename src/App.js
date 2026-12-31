import './App.css';
import Navigation from './Components/Navigation/Navigation';
import Logo from './Components/Logo/Logo';
import ImageLinkForm from './Components/ImageLinkForm/ImageLinkForm';
import Rank from './Components/Rank/Rank';
import FaceRecognition from './Components/FaceRecognition/FaceRecognition';
import SignIn from './Components/SignIn/SignIn';
import Register from './Components/Register/Register';
import ParticlesBg from 'particles-bg';
import { Component } from 'react';
import { API_URL } from './api';

const initialState = {
  input: '',
  imageUrl: '',
  box: null,
  message: '',
  route: 'signin',
  isSignedIn: false,
  user: {
    id: '',
    name: '',
    email: '',
    entries: 0,
    joined: ''
  }
}

class App extends Component {
  constructor() {
    super();
    this.state = initialState;
  }

  loadUser = (data) => {
    this.setState({user: {
      id: data.id,
      name: data.name,
      email: data.email,
      entries: data.entries,
      joined: data.joined
    }})
  }

  // In percent of the picture, so the box also fits when the picture is still
  // loading. Returns null when Clarifai found no face.
  calculateFaceLocation = (data) => {
    const regions = data.outputs[0].data.regions;
    if (!regions || !regions.length) {
      return null;
    }
    const clarifaiFace = regions[0].region_info.bounding_box;
    const percent = (part) => `${Number((part * 100).toFixed(3))}%`;
    return {
      leftCol: percent(clarifaiFace.left_col),
      topRow: percent(clarifaiFace.top_row),
      rightCol: percent(1 - clarifaiFace.right_col),
      bottomRow: percent(1 - clarifaiFace.bottom_row)
    }
  }

  onInputChange = (event) => {
    this.setState({input: event.target.value});
  }

  onButtonSubmit = () => {
    const imageUrl = this.state.input.trim();
    const userId = this.state.user.id;
    if (!imageUrl) {
      return;
    }
    // Drop answers that arrive after another picture was sent or after sign out
    const request = this.lastRequest = {};
    const isCurrent = () => this.lastRequest === request;

    this.setState({imageUrl: imageUrl, box: null, message: ''});
    fetch(`${API_URL}/imageurl`, {
      method: 'post',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({imageUrl: imageUrl})
    })
        .then(response => {
          if (!response.ok) {
            throw new Error('Face detection failed with status ' + response.status);
          }
          return response.json();
        })
        .then(data => {
          const box = this.calculateFaceLocation(data);
          if (isCurrent()) {
            this.setState({box: box, message: box ? '' : 'No face found in this picture.'});
          }
          this.countEntry(userId);
        })
        .catch(err => {
          console.log(err);
          if (isCurrent()) {
            this.setState({message: 'Sorry, we could not check this picture. Check the link and try again.'});
          }
        });
  }

  countEntry = (userId) => {
    fetch(`${API_URL}/image`, {
      method: 'put',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({id: userId})
    })
        .then(response => {
          if (!response.ok) {
            throw new Error('Counting the entry failed with status ' + response.status);
          }
          return response.json();
        })
        .then(count => {
          this.setState(({ user }) => user.id === userId ? {user: {...user, entries: count}} : null);
        })
        .catch(console.log);
  }

  onRouteChange = (route) => {
    if (route === 'signout'){
      this.lastRequest = null;
      this.setState(initialState); // back to the sign in page
      return;
    }
    if (route === 'home') {
      this.setState({isSignedIn: true})
    }
    this.setState({route: route});
  }

  render() {
    const { isSignedIn, imageUrl, route, box, message } = this.state;
    return (
      <div className="App">
        <ParticlesBg color='#ffffff' type='cobweb' bg={true} num={100} />
        <Navigation isSignedIn={isSignedIn} onRouteChange={this.onRouteChange}/>
        <Logo />
        { route === 'home'
          ? <div> 
          <Rank name={this.state.user.name} entries={this.state.user.entries}/>
          <ImageLinkForm onInputChange={this.onInputChange} onButtonSubmit={this.onButtonSubmit}/>
          { message && <p className="f4 white">{message}</p> }
          <FaceRecognition box={box} imageUrl={imageUrl} /> </div>
          : (
            route === 'signin' ?
            <SignIn loadUser={this.loadUser} onRouteChange={this.onRouteChange} />
            : <Register loadUser={this.loadUser} onRouteChange={this.onRouteChange} />
          )
        }
      </div>
    );
  }
}

export default App;