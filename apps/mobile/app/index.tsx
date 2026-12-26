import { StyleSheet, Text, View } from 'react-native';

export default function Index() {
  return <View style={styles.container}><Text style={styles.title}>Expense Tracker</Text><Text>Mobile app scaffold</Text></View>;
}

const styles = StyleSheet.create({ container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#f8fafc' }, title: { fontSize: 24, fontWeight: '600', color: '#0f172a' } });
